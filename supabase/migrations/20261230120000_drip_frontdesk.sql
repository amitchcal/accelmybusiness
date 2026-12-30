begin;
alter table private.workspace_access_denials drop constraint workspace_access_denials_operation_check;
alter table private.workspace_access_denials add constraint workspace_access_denials_operation_check check(operation in
 ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run','seo_read','seo_review','geo_read','geo_review','content_read','content_create','gbp_read','gbp_save','gbp_event','crm_read','crm_move','crm_config','crm_ack','drip_read','drip_write','drip_review','content_review','content_schedule','stack_review','landing_review','micro_review','compliance_review'));
create or replace function private.record_workspace_denial(w uuid, op text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if (select auth.uid()) is null or w is null or op not in ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run','seo_read','seo_review','geo_read','geo_review','content_read','content_create','gbp_read','gbp_save','gbp_event','crm_read','crm_move','crm_config','crm_ack','drip_read','drip_write','drip_review','content_review','content_schedule','stack_review','landing_review','micro_review','compliance_review') then raise exception 'invalid audit request';end if;
 if exists (select 1 from public.workspace_members m where m.workspace_id=w and m.user_id=(select auth.uid())
 and (op in ('read','economics_read') or (op='rename' and m.role in ('owner','admin'))
 or (op='economics_save' and m.role in ('owner','admin','manager'))
 or (op in ('approval_read','approval_submit','brain_read','brain_submit','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run','seo_read','geo_read','content_read','content_create','gbp_read','gbp_save','gbp_event','crm_read','crm_move','crm_ack','drip_read','drip_write') and m.role in ('owner','admin','manager','editor'))
 or (op in ('approval_review','approval_simulate','stack_review','landing_review','micro_review','compliance_review','seo_review','geo_review','content_review','content_schedule') and m.role in ('owner','admin','manager'))
 or (op in ('brain_review','crm_config','drip_review') and m.role='owner'))) then return;end if;
 insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation) values((select auth.uid()),w,op);
end;$$;







-- US-7.2: exact, owner-reviewed sandbox campaigns; never deliver external messages.
create table public.drip_templates(
 id uuid primary key default gen_random_uuid(),agency_id uuid not null,workspace_id uuid not null,created_at timestamptz not null default now(),created_by uuid not null references auth.users(id),
 request_key uuid not null,input_json jsonb not null,payload_hash text not null check(payload_hash~'^[a-f0-9]{64}$'),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),reviewed_by uuid references auth.users(id),reviewed_at timestamptz,
 unique(agency_id,workspace_id,id),unique(workspace_id,request_key),foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 check((status='pending' and reviewed_by is null and reviewed_at is null) or (status<>'pending' and reviewed_by is not null and reviewed_at is not null))
);
alter table public.drip_templates enable row level security;
revoke all on public.drip_templates from public,anon,authenticated;
grant select on public.drip_templates to authenticated;
create policy drip_templates_read on public.drip_templates for select to authenticated using(private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));
create function private.drip_template_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='DELETE' or (new.id,new.agency_id,new.workspace_id,new.created_at,new.created_by,new.request_key,new.input_json,new.payload_hash) is distinct from (old.id,old.agency_id,old.workspace_id,old.created_at,old.created_by,old.request_key,old.input_json,old.payload_hash) or old.status<>'pending' or new.status not in ('approved','rejected') then raise exception 'immutable template or invalid review';end if;return new;
end;$$;
create trigger drip_template_guard before update or delete on public.drip_templates for each row execute function private.drip_template_guard();
alter table public.leads add column opted_in_sms boolean not null default false,add column drip_last_whatsapp_reply timestamptz;
alter table public.drip_sequences add column template_id uuid,add column template_hash text,add column enrolled_by uuid references auth.users(id),add column consent_refs jsonb,add column started_at timestamptz,add column next_due_at timestamptz,add column touch_count integer not null default 0 check(touch_count between 0 and 7),add column ended_at timestamptz,add column exit_reason text;
alter table public.drip_sequences add foreign key(agency_id,workspace_id,template_id) references public.drip_templates(agency_id,workspace_id,id);
alter table public.drip_sequences add constraint drip_managed_shape check(template_id is null or (template_hash~'^[a-f0-9]{64}$' and enrolled_by is not null and consent_refs is not null and started_at is not null and status in ('active','halted','completed') and ((status='active' and touch_count<7 and next_due_at is not null and ended_at is null and exit_reason is null) or (status='completed' and touch_count=7 and next_due_at is null and ended_at is not null) or (status='halted' and next_due_at is null and ended_at is not null and exit_reason is not null))));
create unique index drip_one_managed_per_lead on public.drip_sequences(workspace_id,lead_id) where template_id is not null;
alter table public.message_logs add column drip_id uuid,add column touch_number integer,add column reviewed_payload_hash text,add column scheduled_for timestamptz;
alter table public.message_logs add foreign key(agency_id,workspace_id,drip_id) references public.drip_sequences(agency_id,workspace_id,id);
alter table public.message_logs add constraint drip_message_shape check(drip_id is null or (status='simulated' and touch_number between 1 and 7 and reviewed_payload_hash~'^[a-f0-9]{64}$' and scheduled_for is not null));
create unique index drip_message_once on public.message_logs(drip_id,touch_number) where drip_id is not null;
create table public.drip_exit_events(
 id uuid primary key default gen_random_uuid(),agency_id uuid not null,workspace_id uuid not null,created_at timestamptz not null default now(),lead_id uuid not null,
 source text not null check(source in ('sandbox','whatsapp','razorpay')),event_ref text not null,kind text not null check(kind in ('reply','stop','payment','anger','refund')),channel text not null check(channel in ('whatsapp','email','sms','payment')),request_hash text not null,
 recorded_by uuid references auth.users(id),assigned_to uuid references auth.users(id),handoff_ack_by uuid references auth.users(id),handoff_ack_at timestamptz,
 unique(workspace_id,source,event_ref),foreign key(agency_id,workspace_id,lead_id) references public.leads(agency_id,workspace_id,id),
 check((handoff_ack_by is null)=(handoff_ack_at is null))
);
alter table public.drip_exit_events enable row level security;
revoke all on public.drip_exit_events from public,anon,authenticated;
grant select on public.drip_exit_events to authenticated;
create policy drip_exit_read on public.drip_exit_events for select to authenticated using(private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));
create function private.drip_ref(t text) returns boolean language sql immutable set search_path='' as $$select coalesce(t~'^[A-Za-z0-9_:-]{1,128}$',false)$$;
create function private.drip_valid(x jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare s jsonb;ch text;prev integer:=-1;n integer;
begin
 if jsonb_typeof(x) is distinct from 'object' or not(x ?& array['name','steps','emailAuthRef','authorized']) or (select count(*) from jsonb_object_keys(x))<>4 or x->'authorized' is distinct from 'true'::jsonb or not private.gbp_string(x->'name',100,true) or jsonb_typeof(x->'emailAuthRef') is distinct from 'string' or not private.drip_ref(x->>'emailAuthRef') or jsonb_typeof(x->'steps') is distinct from 'array' or jsonb_array_length(x->'steps')<>7 then return false;end if;
 for s in select value from jsonb_array_elements(x->'steps') loop
 if jsonb_typeof(s) is distinct from 'object' or not(s ?& array['channel','offsetHours','category','body','templateRef','evidenceRef','entityId','header','contentId']) or (select count(*) from jsonb_object_keys(s))<>9 or jsonb_typeof(s->'offsetHours') is distinct from 'number' or s->>'offsetHours'!~'^[0-9]{1,3}$' or not private.gbp_string(s->'body',1000,true) or private.content_private(s->>'body') or jsonb_typeof(s->'templateRef') is distinct from 'string' or jsonb_typeof(s->'evidenceRef') is distinct from 'string' or not private.drip_ref(s->>'templateRef') or not private.drip_ref(s->>'evidenceRef') or s->>'category' not in ('utility','marketing') or s->>'category' is null or not private.gbp_string(s->'entityId',30) or not private.gbp_string(s->'header',11) or not private.gbp_string(s->'contentId',30) then return false;end if;
 n=(s->>'offsetHours')::integer;ch=s->>'channel';
 if n>720 or n<=prev or (prev>=0 and n-prev<24) or (prev=-1 and n<>0) or ch is null or ch not in ('whatsapp','email','sms') then return false;end if;prev=n;
 if ch='sms' then
 if s->>'entityId'!~'^[0-9]{1,30}$' or s->>'contentId'!~'^[0-9]{1,30}$' or s->>'header'!~'^[A-Za-z0-9-]{1,11}$' then return false;end if;
 elsif s->>'entityId'<>'' or s->>'header'<>'' or s->>'contentId'<>'' then return false;end if;
 if ch='email' and position('{{unsubscribe_url}}' in s->>'body')=0 then return false;end if;
 if ch in ('whatsapp','sms') and s->>'body'!~* '\mSTOP\M' then return false;end if;
 end loop;
 return (select count(distinct value->>'channel')=3 from jsonb_array_elements(x->'steps'));
end;$$;
create function public.create_drip_template(w uuid,k uuid,x jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r public.drip_templates;h text;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'drip_write');return null;end if;
 if k is null or not private.drip_valid(x) then return jsonb_build_object('outcome','invalid');end if;
 perform 1 from public.workspaces where id=w and agency_id=a for update;
 select * into r from public.drip_templates where workspace_id=w and request_key=k;
 if found then return jsonb_build_object('outcome',case when r.input_json=x and r.created_by=actor then 'ok' else 'conflict' end);end if;
 h=private.stack_hash(jsonb_build_object('workspace',w,'v',1,'input',x));
 insert into public.drip_templates(agency_id,workspace_id,created_by,request_key,input_json,payload_hash) values(a,w,actor,k,x,h) returning * into r;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'drip_template_created',r.id,jsonb_build_object('payload_hash',h));
 return jsonb_build_object('outcome','ok');
end;$$;
create function public.review_drip_template(w uuid,t uuid,h text,decision text,checked boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r public.drip_templates;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role='owner' for share;
 if not found then perform private.record_workspace_denial(w,'drip_review');return null;end if;
 if checked is distinct from true or decision is null or decision not in ('approve','reject') then return jsonb_build_object('outcome','invalid');end if;
 perform 1 from public.workspaces where id=w and agency_id=a for update;
 select * into r from public.drip_templates where workspace_id=w and agency_id=a and id=t for update;
 if not found then return null;end if;
 if r.status<>'pending' or r.payload_hash is distinct from h or r.payload_hash<>private.stack_hash(jsonb_build_object('workspace',w,'v',1,'input',r.input_json)) then return jsonb_build_object('outcome','conflict');end if;
 update public.drip_templates set status=case when decision='approve' then 'approved' else 'rejected' end,reviewed_by=actor,reviewed_at=now() where id=t;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'drip_template_'||decision,t,jsonb_build_object('payload_hash',h));
 return jsonb_build_object('outcome','ok');
end;$$;
create function public.enroll_drip(w uuid,l uuid,t uuid,h text,consent jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r public.drip_templates;ld public.leads;d uuid;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'drip_write');return null;end if;
 if jsonb_typeof(consent) is distinct from 'object' or (select count(*) from jsonb_object_keys(consent))<>3 or not(consent ?& array['whatsapp','email','sms']) or jsonb_typeof(consent->'whatsapp') is distinct from 'string' or jsonb_typeof(consent->'email') is distinct from 'string' or jsonb_typeof(consent->'sms') is distinct from 'string' or not private.drip_ref(consent->>'whatsapp') or not private.drip_ref(consent->>'email') or not private.drip_ref(consent->>'sms') then return jsonb_build_object('outcome','invalid');end if;
 perform 1 from public.workspaces where id=w and agency_id=a for update;
 select * into ld from public.leads where id=l and workspace_id=w and agency_id=a for update;if not found then return null;end if;
 select * into r from public.drip_templates where id=t and workspace_id=w and agency_id=a;if not found then return null;end if;
 if r.status<>'approved' or r.payload_hash is distinct from h or r.payload_hash<>private.stack_hash(jsonb_build_object('workspace',w,'v',1,'input',r.input_json)) or ld.phone is null or ld.email is null or ld.unsubscribed_at is not null or ld.crm_needs_human or ld.stage in ('won','lost') or exists(select 1 from public.payments where workspace_id=w and lead_id=l and status='paid') or exists(select 1 from public.drip_exit_events where workspace_id=w and lead_id=l) or exists(select 1 from public.drip_sequences where workspace_id=w and lead_id=l and template_id is not null) then return jsonb_build_object('outcome','blocked');end if;
 insert into public.drip_sequences(agency_id,workspace_id,lead_id,steps,status,template_id,template_hash,enrolled_by,consent_refs,started_at,next_due_at) values(a,w,l,r.input_json->'steps','active',t,h,actor,consent,now(),now()) returning id into d;
 -- Consent is explicitly attested for each channel by the operator; never inferred from lead capture.
 update public.leads set opted_in_whatsapp=true,opted_in_email=true,opted_in_sms=true,drip_status='active' where id=l;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'drip_enrolled',d,jsonb_build_object('template_hash',h,'simulation_only',true));
 return jsonb_build_object('outcome','ok');
end;$$;
-- All simulated touch and exit paths lock the workspace before the sequence/lead.
create function private.drip_exit_core(w uuid,a uuid,l uuid,src text,ref text,kind_arg text,ch text,actor uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare ld public.leads;e public.drip_exit_events;h text;assignee uuid;human boolean;
begin
 if not private.drip_ref(ref) or kind_arg is null or kind_arg not in ('reply','stop','payment','anger','refund') or ch is null or ch not in ('whatsapp','email','sms','payment') or (kind_arg='payment')<>(ch='payment') then return jsonb_build_object('outcome','invalid');end if;
 select * into ld from public.leads where workspace_id=w and agency_id=a and id=l for update;if not found then return jsonb_build_object('outcome','not_found');end if;
 h=private.stack_hash(jsonb_build_object('lead',l,'kind',kind_arg,'channel',ch));
 select * into e from public.drip_exit_events where workspace_id=w and source=src and event_ref=ref;
 if found then return jsonb_build_object('outcome',case when e.request_hash=h then 'duplicate' else 'conflict' end);end if;
 human=kind_arg in ('anger','refund');
 if human then
 assignee=ld.crm_assignee;
 if assignee is null or not exists(select 1 from public.workspace_members where workspace_id=w and user_id=assignee and role in ('owner','admin','manager','editor')) then select user_id into assignee from public.workspace_members where workspace_id=w and role in ('owner','admin','manager','editor') order by case when role='owner' then 0 else 1 end,user_id limit 1;end if;
 end if;
 insert into public.drip_exit_events(agency_id,workspace_id,lead_id,source,event_ref,kind,channel,request_hash,recorded_by,assigned_to) values(a,w,l,src,ref,kind_arg,ch,h,actor,assignee) returning * into e;
 update public.drip_sequences set status='halted',next_due_at=null,ended_at=now(),exit_reason=kind_arg where workspace_id=w and agency_id=a and lead_id=l and status='active' and template_id is not null;
 update public.leads set drip_status='halted',unsubscribed_at=case when kind_arg='stop' then coalesce(unsubscribed_at,now()) else unsubscribed_at end,
 opted_in_whatsapp=case when kind_arg='stop' then false else opted_in_whatsapp end,opted_in_email=case when kind_arg='stop' then false else opted_in_email end,opted_in_sms=case when kind_arg='stop' then false else opted_in_sms end,
 crm_needs_human=crm_needs_human or human,drip_last_whatsapp_reply=case when ch='whatsapp' then now() else drip_last_whatsapp_reply end where id=l;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'drip_exit_recorded',e.id,jsonb_build_object('kind',kind_arg,'source',src,'external_delivery',false));
 return jsonb_build_object('outcome','ok');
end;$$;
create function public.record_drip_exit(w uuid,l uuid,ref text,kind_arg text,ch text) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'drip_write');return null;end if;
 perform 1 from public.workspaces where id=w and agency_id=a for update;
 return private.drip_exit_core(w,a,l,'sandbox',ref,kind_arg,ch,actor);
end;$$;
-- Trusted normalized sandbox adapter for configured WhatsApp/Razorpay sources only.
-- It is not a provider signature verifier; no payment is marked paid.
create function public.ingest_drip_exit(w uuid,secret text,x jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare cfg private.crm_config;src text;kind_arg text;l uuid;
begin
 if w is null or secret is null or secret!~'^[a-f0-9]{64}$' then return jsonb_build_object('outcome','unauthorized');end if;
 select * into cfg from private.crm_config where workspace_id=w;
 if not found or cfg.secret_hash is distinct from encode(sha256(convert_to(secret,'UTF8')),'hex') then return jsonb_build_object('outcome','unauthorized');end if;
 perform 1 from public.workspaces where id=w and agency_id=cfg.agency_id for update;
 select * into cfg from private.crm_config where workspace_id=w;
 if not found or cfg.secret_hash is distinct from encode(sha256(convert_to(secret,'UTF8')),'hex') then return jsonb_build_object('outcome','unauthorized');end if;
 if jsonb_typeof(x) is distinct from 'object' or octet_length(x::text)>2000 or (select count(*) from jsonb_object_keys(x))<>4 or not(x ?& array['source','eventId','leadId','kind']) or jsonb_typeof(x->'eventId') is distinct from 'string' or jsonb_typeof(x->'leadId') is distinct from 'string' or x->>'leadId'!~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return jsonb_build_object('outcome','invalid');end if;
 src=x->>'source';kind_arg=x->>'kind';l=(x->>'leadId')::uuid;
 if src is null or not(src=any(cfg.sources)) or src not in ('whatsapp','razorpay') then return jsonb_build_object('outcome','unauthorized');end if;
 if kind_arg is null or (src='razorpay' and kind_arg<>'payment') or (src='whatsapp' and kind_arg not in ('reply','stop','anger','refund')) then return jsonb_build_object('outcome','invalid');end if;
 return private.drip_exit_core(w,cfg.agency_id,l,src,x->>'eventId',kind_arg,case when src='razorpay' then 'payment' else 'whatsapp' end,null);
end;$$;
create function public.simulate_drip_touch(w uuid,d uuid,expected integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r public.drip_sequences;t public.drip_templates;ld public.leads;s jsonb;reason text;next_time timestamptz;ch text;n integer;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'drip_write');return null;end if;
 perform 1 from public.workspaces where id=w and agency_id=a for update;
 select * into r from public.drip_sequences where id=d and workspace_id=w and agency_id=a and template_id is not null for update;
 if not found then return null;end if;
 if r.status<>'active' then return jsonb_build_object('outcome','blocked');end if;
 if expected is distinct from r.touch_count then return jsonb_build_object('outcome','conflict');end if;
 select * into ld from public.leads where id=r.lead_id and workspace_id=w and agency_id=a for update;
 select * into t from public.drip_templates where id=r.template_id and workspace_id=w and agency_id=a;
 if ld.unsubscribed_at is not null or not(ld.opted_in_whatsapp and ld.opted_in_email and ld.opted_in_sms) then reason='consent_revoked';
 elsif ld.crm_needs_human then reason='human_escalation';
 elsif ld.stage in ('won','lost') or exists(select 1 from public.payments where workspace_id=w and lead_id=ld.id and status='paid') then reason='closed_or_paid';
 elsif exists(select 1 from public.drip_exit_events where workspace_id=w and lead_id=ld.id) then reason='exit_event';
 elsif t.status<>'approved' or t.payload_hash is distinct from r.template_hash or t.payload_hash<>private.stack_hash(jsonb_build_object('workspace',w,'v',1,'input',t.input_json)) or r.steps is distinct from t.input_json->'steps' or not private.drip_valid(t.input_json) then reason='approval_invalid';end if;
 if reason is not null then
 update public.drip_sequences set status='halted',next_due_at=null,ended_at=now(),exit_reason=reason where id=d;update public.leads set drip_status='halted' where id=ld.id;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'drip_halted',d,jsonb_build_object('reason',reason));
 return jsonb_build_object('outcome','blocked');end if;
 if r.next_due_at>now() then return jsonb_build_object('outcome','not_due');end if;
 s=r.steps->r.touch_count;ch=s->>'channel';n=r.touch_count+1;
 -- Every WhatsApp drip touch is a reviewed categorized template, never freeform.
 -- A reply opens a service window but also terminates the drip; only a separate human service flow may use it.
 insert into public.message_logs(agency_id,workspace_id,lead_id,channel,template_name,template_category,dlt_template_id,status,drip_id,touch_number,reviewed_payload_hash,scheduled_for)
 values(a,w,ld.id,ch,s->>'templateRef',s->>'category',nullif(s->>'contentId',''),'simulated',d,n,r.template_hash,r.next_due_at);
 if n=7 then update public.drip_sequences set touch_count=n,status='completed',ended_at=now(),next_due_at=null where id=d;update public.leads set drip_status='completed' where id=ld.id;
 else
 next_time=greatest(r.started_at+make_interval(hours=>(r.steps->n->>'offsetHours')::integer),now()+make_interval(hours=>(r.steps->n->>'offsetHours')::integer-(s->>'offsetHours')::integer));
 update public.drip_sequences set touch_count=n,next_due_at=next_time where id=d;end if;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'drip_touch_simulated',d,jsonb_build_object('step',n,'channel',ch,'template_hash',r.template_hash,'external_delivery',false));
 return jsonb_build_object('outcome','ok');
end;$$;
create function public.ack_drip_handoff(w uuid,e uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r public.drip_exit_events;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'drip_write');return null;end if;
 select * into r from public.drip_exit_events where id=e and workspace_id=w and agency_id=a and kind in ('anger','refund') for update;if not found then return null;end if;
 if r.assigned_to is distinct from actor and not exists(select 1 from public.workspace_members where workspace_id=w and user_id=actor and role='owner') then return null;end if;
 if r.handoff_ack_at is null then
 update public.drip_exit_events set handoff_ack_at=now(),handoff_ack_by=actor where id=e;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'drip_handoff_acknowledged',e,'{}');end if;
 return jsonb_build_object('outcome','ok');
end;$$;
create function public.list_drip(w uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r jsonb;
begin
 select jsonb_build_object('workspaceName',x.name,'role',x.role,'actor',auth.uid(),
 'templates',coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc,t.id) from (select * from public.drip_templates where workspace_id=w and agency_id=x.agency_id order by created_at desc,id limit 20)t),'[]'::jsonb),
 'sequences',coalesce((select jsonb_agg(to_jsonb(d) order by d.created_at desc,d.id) from (select * from public.drip_sequences where workspace_id=w and agency_id=x.agency_id and template_id is not null order by created_at desc,id limit 200)d),'[]'::jsonb),
 'leads',coalesce((select jsonb_agg(to_jsonb(l) order by l.created_at desc,l.id) from (select id,created_at,email,phone,stage,drip_status,crm_needs_human,unsubscribed_at,coalesce(drip_last_whatsapp_reply<=now() and drip_last_whatsapp_reply>now()-interval '24 hours',false) as service_window_open from public.leads where workspace_id=w and agency_id=x.agency_id order by created_at desc,id limit 200)l),'[]'::jsonb),
 'exits',coalesce((select jsonb_agg(to_jsonb(e) order by e.created_at desc,e.id) from (select * from public.drip_exit_events where workspace_id=w and agency_id=x.agency_id order by created_at desc,id limit 100)e),'[]'::jsonb),
 'messages',coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at desc,m.id) from (select * from public.message_logs where workspace_id=w and agency_id=x.agency_id and drip_id is not null order by created_at desc,id limit 100)m),'[]'::jsonb))
 into r from public.list_my_workspaces() x where x.id=w and x.role in ('owner','admin','manager','editor');
 if r is null then perform private.record_workspace_denial(w,'drip_read');end if;return r;
end;$$;
revoke all on function private.drip_template_guard(),private.drip_ref(text),private.drip_valid(jsonb),private.drip_exit_core(uuid,uuid,uuid,text,text,text,text,uuid) from public,anon,authenticated;
revoke all on function public.create_drip_template(uuid,uuid,jsonb),public.review_drip_template(uuid,uuid,text,text,boolean),public.enroll_drip(uuid,uuid,uuid,text,jsonb),public.record_drip_exit(uuid,uuid,text,text,text),public.ingest_drip_exit(uuid,text,jsonb),public.simulate_drip_touch(uuid,uuid,integer),public.ack_drip_handoff(uuid,uuid),public.list_drip(uuid) from public,anon,authenticated;
grant execute on function public.ingest_drip_exit(uuid,text,jsonb) to anon,authenticated;
grant execute on function public.create_drip_template(uuid,uuid,jsonb),public.review_drip_template(uuid,uuid,text,text,boolean),public.enroll_drip(uuid,uuid,uuid,text,jsonb),public.record_drip_exit(uuid,uuid,text,text,text),public.simulate_drip_touch(uuid,uuid,integer),public.ack_drip_handoff(uuid,uuid),public.list_drip(uuid) to authenticated;
commit;
