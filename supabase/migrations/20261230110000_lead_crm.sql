begin;
alter table private.workspace_access_denials drop constraint workspace_access_denials_operation_check;
alter table private.workspace_access_denials add constraint workspace_access_denials_operation_check check(operation in
 ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run','seo_read','seo_review','geo_read','geo_review','content_read','content_create','gbp_read','gbp_save','gbp_event','crm_read','crm_move','crm_config','crm_ack','content_review','content_schedule','stack_review','landing_review','micro_review','compliance_review'));
create or replace function private.record_workspace_denial(w uuid, op text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if (select auth.uid()) is null or w is null or op not in ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run','seo_read','seo_review','geo_read','geo_review','content_read','content_create','gbp_read','gbp_save','gbp_event','crm_read','crm_move','crm_config','crm_ack','content_review','content_schedule','stack_review','landing_review','micro_review','compliance_review') then raise exception 'invalid audit request';end if;
 if exists (select 1 from public.workspace_members m where m.workspace_id=w and m.user_id=(select auth.uid())
 and (op in ('read','economics_read') or (op='rename' and m.role in ('owner','admin'))
 or (op='economics_save' and m.role in ('owner','admin','manager'))
 or (op in ('approval_read','approval_submit','brain_read','brain_submit','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run','seo_read','geo_read','content_read','content_create','gbp_read','gbp_save','gbp_event','crm_read','crm_move','crm_ack') and m.role in ('owner','admin','manager','editor'))
 or (op in ('approval_review','approval_simulate','stack_review','landing_review','micro_review','compliance_review','seo_review','geo_review','content_review','content_schedule') and m.role in ('owner','admin','manager'))
 or (op in ('brain_review','crm_config') and m.role='owner'))) then return;end if;
 insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation) values((select auth.uid()),w,op);
end;$$;







-- US-7.1: one normalized webhook contract for explicitly configured sources.
-- Reject pre-existing collisions at migration instead of silently merging historic leads.
create unique index crm_leads_phone on public.leads(workspace_id,phone) where phone is not null;
create unique index crm_leads_email on public.leads(workspace_id,lower(btrim(email))) where email is not null;
alter table public.leads add column crm_assignee uuid references auth.users(id),add column crm_score_json jsonb,add column crm_last_source text,
 add column crm_updated_at timestamptz,add column crm_needs_human boolean not null default false;
create table private.crm_config(
 agency_id uuid not null,workspace_id uuid primary key,secret_hash text check(secret_hash~'^[a-f0-9]{64}$'),
 sources text[] not null default '{}',cursor bigint not null default 0 check(cursor>=0),configured_at timestamptz not null default now(),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 check((secret_hash is null and cardinality(sources)=0) or (secret_hash is not null and cardinality(sources)>0))
);
revoke all on private.crm_config from public,anon,authenticated;
create table public.crm_ingest_events(
 id uuid primary key default gen_random_uuid(),agency_id uuid not null,workspace_id uuid not null,created_at timestamptz not null default now(),
 source text not null check(source in ('website','meta','whatsapp','razorpay')),event_ref text not null,request_hash text not null check(request_hash~'^[a-f0-9]{64}$'),
 lead_id uuid,outcome text not null check(outcome in ('created','updated','identity_conflict')),attribution jsonb not null,score_json jsonb,
 unique(agency_id,workspace_id,id),unique(workspace_id,source,event_ref),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 foreign key(agency_id,workspace_id,lead_id) references public.leads(agency_id,workspace_id,id),
 check((outcome='identity_conflict' and lead_id is null and score_json is null) or (outcome<>'identity_conflict' and lead_id is not null and score_json is not null))
);
create table public.crm_sales_alerts(
 id uuid primary key default gen_random_uuid(),agency_id uuid not null,workspace_id uuid not null,created_at timestamptz not null default now(),
 event_id uuid not null,lead_id uuid,assigned_to uuid references auth.users(id),kind text not null check(kind in ('new_lead','lead_update','human_escalation','identity_conflict')),
 acknowledged_by uuid references auth.users(id),acknowledged_at timestamptz,
 foreign key(agency_id,workspace_id,event_id) references public.crm_ingest_events(agency_id,workspace_id,id),
 foreign key(agency_id,workspace_id,lead_id) references public.leads(agency_id,workspace_id,id),
 unique(event_id),check((acknowledged_by is null)=(acknowledged_at is null))
);
alter table public.crm_ingest_events enable row level security;
alter table public.crm_sales_alerts enable row level security;
revoke all on public.crm_ingest_events,public.crm_sales_alerts from public,anon,authenticated;
grant select on public.crm_ingest_events,public.crm_sales_alerts to authenticated;
create policy crm_events_read on public.crm_ingest_events for select to authenticated using(private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));
create policy crm_alerts_read on public.crm_sales_alerts for select to authenticated using(private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));
create trigger crm_event_immutable before update or delete on public.crm_ingest_events for each row execute function private.gbp_immutable();
create function private.crm_phone(t text) returns text language plpgsql immutable set search_path='' as $$
declare n text;
begin
 if t is null or btrim(t)='' then return null;end if;
 if t!~ '^\+?[0-9() .-]+$' or length(t)>32 then raise exception 'invalid phone';end if;
 n=regexp_replace(t,'[^0-9]','','g');
 if n~ '^[6-9][0-9]{9}$' and left(btrim(t),1)<>'+' then return '+91'||n;end if;
 if n~ '^91[6-9][0-9]{9}$' then return '+'||n;end if;
 if n~ '^0[6-9][0-9]{9}$' and left(btrim(t),1)<>'+' then return '+91'||right(n,10);end if;
 raise exception 'invalid India mobile';
end;$$;
create function private.crm_email(t text) returns text language plpgsql immutable set search_path='' as $$
declare n text:=lower(btrim(t));
begin
 if n is null or n='' then return null;end if;
 if length(n)>254 or n!~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@[a-z0-9]([a-z0-9.-]*[a-z0-9])?[.][a-z]{2,63}$' then raise exception 'invalid email';end if;return n;
end;$$;
create function public.configure_crm(w uuid,h text,src text[]) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role='owner' for share;
 if not found then perform private.record_workspace_denial(w,'crm_config');return null;end if;
 if src is null or cardinality(src)>4 or (select count(distinct v) from unnest(src)v)<>cardinality(src) or exists(select 1 from unnest(src)v where v not in ('website','meta','whatsapp','razorpay')) or (h is null and cardinality(src)<>0) or (h is not null and (h!~'^[a-f0-9]{64}$' or cardinality(src)=0)) then return jsonb_build_object('outcome','invalid');end if;
 perform 1 from public.workspaces where id=w and agency_id=a for update;
 insert into private.crm_config(agency_id,workspace_id,secret_hash,sources) values(a,w,h,src)
 on conflict(workspace_id) do update set secret_hash=excluded.secret_hash,sources=excluded.sources,configured_at=now();
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,metadata) values(a,w,actor,'crm_webhook_configured',jsonb_build_object('enabled',h is not null,'sources',src));
 return jsonb_build_object('outcome','ok');
end;$$;
create function public.ingest_crm(w uuid,secret text,x jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare cfg private.crm_config;src text;ref text;ph text;em text;k text;attribution jsonb;hash text;previous public.crm_ingest_events;lead public.leads;phone_id uuid;email_id uuid;assignee uuid;pool uuid[];rating text;score_data jsonb;points integer;escalation text;human boolean;result text;ev uuid;alert_kind text;
begin
 if secret is null or secret!~'^[a-f0-9]{64}$' or w is null then return jsonb_build_object('outcome','unauthorized');end if;
 select * into cfg from private.crm_config where workspace_id=w;
 if not found or cfg.secret_hash is distinct from encode(sha256(convert_to(secret,'UTF8')),'hex') then return jsonb_build_object('outcome','unauthorized');end if;
 -- Serialize with configuration, duplicate detection, assignment and pipeline updates.
 perform 1 from public.workspaces where id=w and agency_id=cfg.agency_id for update;
 select * into cfg from private.crm_config where workspace_id=w;
 if not found or cfg.secret_hash is distinct from encode(sha256(convert_to(secret,'UTF8')),'hex') then return jsonb_build_object('outcome','unauthorized');end if;
 if jsonb_typeof(x) is distinct from 'object' or octet_length(x::text)>16000 or exists(select 1 from jsonb_object_keys(x)q(key_name) where key_name not in ('source','eventId','phone','email','intent','escalation','utm_source','utm_medium','utm_campaign','utm_content','utm_term','gclid')) or not(x ?& array['source','eventId','intent','escalation']) then return jsonb_build_object('outcome','invalid');end if;
 src=x->>'source';ref=x->>'eventId';escalation=x->>'escalation';
 if src is null or not(src=any(cfg.sources)) then return jsonb_build_object('outcome','unauthorized');end if;
 if jsonb_typeof(x->'source') is distinct from 'string' or jsonb_typeof(x->'eventId') is distinct from 'string' or ref!~'^[A-Za-z0-9_:-]{1,128}$' or jsonb_typeof(x->'intent') is distinct from 'string' or x->>'intent' not in ('quote','consultation','information','unknown') or jsonb_typeof(x->'escalation') is distinct from 'string' or escalation not in ('none','anger','refund') then return jsonb_build_object('outcome','invalid');end if;
 foreach k in array array['phone','email','utm_source','utm_medium','utm_campaign','utm_content','utm_term','gclid'] loop
 if x ? k and x->k<>'null'::jsonb and (jsonb_typeof(x->k) is distinct from 'string' or length(x->>k)>254 or (x->>k)~'[[:cntrl:]]') then return jsonb_build_object('outcome','invalid');end if;end loop;
 begin ph=private.crm_phone(x->>'phone');em=private.crm_email(x->>'email');exception when others then return jsonb_build_object('outcome','invalid');end;
 if ph is null and em is null then return jsonb_build_object('outcome','invalid');end if;
 attribution=jsonb_strip_nulls(jsonb_build_object('utm_source',nullif(btrim(x->>'utm_source'),''),'utm_medium',nullif(btrim(x->>'utm_medium'),''),'utm_campaign',nullif(btrim(x->>'utm_campaign'),''),'utm_content',nullif(btrim(x->>'utm_content'),''),'utm_term',nullif(btrim(x->>'utm_term'),''),'gclid',nullif(btrim(x->>'gclid'),'')));
 hash=private.stack_hash(x||jsonb_build_object('phone',ph,'email',em));
 select * into previous from public.crm_ingest_events where workspace_id=w and source=src and event_ref=ref;
 if found then return jsonb_build_object('outcome',case when previous.request_hash<>hash then 'replay_conflict' when previous.outcome='identity_conflict' then 'identity_conflict' else 'duplicate' end);end if;
 select id into phone_id from public.leads where workspace_id=w and agency_id=cfg.agency_id and phone=ph;
 select id into email_id from public.leads where workspace_id=w and agency_id=cfg.agency_id and lower(btrim(email))=em;
 if phone_id is not null or email_id is not null then
 select * into lead from public.leads where workspace_id=w and id=coalesce(phone_id,email_id) for update;
 end if;
 -- Do not overwrite a different established identifier or merge two records.
 if (phone_id is not null and email_id is not null and phone_id<>email_id) or (lead.id is not null and ((ph is not null and lead.phone is not null and lead.phone<>ph) or (em is not null and lead.email is not null and lower(btrim(lead.email))<>em))) then
 result='identity_conflict';lead.id=null;alert_kind='identity_conflict';
 else
 human=escalation<>'none';
 points=case x->>'intent' when 'quote' then 70 when 'consultation' then 50 when 'information' then 25 else 0 end +case when ph is not null and em is not null then 10 else 0 end;
 rating=case when points>=70 then 'hot' when points>=40 then 'warm' else 'cold' end;
 score_data=jsonb_build_object('rating',upper(rating),'points',points,'intent',x->>'intent','humanRequired',human or coalesce(lead.crm_needs_human,false),'escalation',escalation,'ruleVersion',1);
 assignee=lead.crm_assignee;
 if assignee is not null and not exists(select 1 from public.workspace_members where workspace_id=w and user_id=assignee and role in ('owner','admin','manager','editor')) then assignee=null;end if;
 if assignee is null then
 select array_agg(user_id order by user_id) into pool from public.workspace_members where workspace_id=w and agency_id=cfg.agency_id and role in ('owner','admin','manager','editor');
 if cardinality(pool)>0 then assignee=pool[1+(cfg.cursor%cardinality(pool))::integer];update private.crm_config set cursor=cursor+1 where workspace_id=w;end if;
 end if;
 if lead.id is null then
 result='created';
 insert into public.leads(agency_id,workspace_id,phone,email,utm_source,utm_medium,utm_campaign,utm_content,utm_term,gclid,score,crm_score_json,crm_assignee,crm_last_source,crm_updated_at,crm_needs_human)
 values(cfg.agency_id,w,ph,em,attribution->>'utm_source',attribution->>'utm_medium',attribution->>'utm_campaign',attribution->>'utm_content',attribution->>'utm_term',attribution->>'gclid',rating,score_data,assignee,src,now(),human) returning * into lead;
 else
 result='updated';
 update public.leads l set phone=coalesce(l.phone,ph),email=coalesce(l.email,em),utm_source=coalesce(l.utm_source,attribution->>'utm_source'),utm_medium=coalesce(l.utm_medium,attribution->>'utm_medium'),utm_campaign=coalesce(l.utm_campaign,attribution->>'utm_campaign'),utm_content=coalesce(l.utm_content,attribution->>'utm_content'),utm_term=coalesce(l.utm_term,attribution->>'utm_term'),gclid=coalesce(l.gclid,attribution->>'gclid'),score=rating,crm_score_json=score_data,crm_assignee=assignee,crm_last_source=src,crm_updated_at=now(),crm_needs_human=l.crm_needs_human or human where l.id=lead.id returning * into lead;
 end if;
 alert_kind=case when lead.crm_needs_human then 'human_escalation' when result='created' then 'new_lead' else 'lead_update' end;
 end if;
 insert into public.crm_ingest_events(agency_id,workspace_id,source,event_ref,request_hash,lead_id,outcome,attribution,score_json) values(cfg.agency_id,w,src,ref,hash,lead.id,result,attribution,score_data) returning id into ev;
 insert into public.crm_sales_alerts(agency_id,workspace_id,event_id,lead_id,assigned_to,kind) values(cfg.agency_id,w,ev,lead.id,assignee,alert_kind);
 insert into public.security_audit_events(agency_id,workspace_id,event_type,target_id,metadata) values(cfg.agency_id,w,'crm_ingest',ev,jsonb_build_object('source',src,'outcome',result,'alert',alert_kind));
 return jsonb_build_object('outcome',result);
end;$$;
create function public.list_crm(w uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r text;nm text;
begin
 if actor is null then raise exception 'authentication required';end if;
 select m.agency_id,m.role,b.name into a,r,nm from public.workspace_members m join public.workspaces b on b.id=m.workspace_id and b.agency_id=m.agency_id where m.workspace_id=w and m.user_id=actor and m.role in ('owner','admin','manager','editor');
 if not found then perform private.record_workspace_denial(w,'crm_read');return null;end if;
 return jsonb_build_object('workspaceName',nm,'role',r,
 'config',coalesce((select jsonb_build_object('enabled',secret_hash is not null,'sources',sources,'configuredAt',configured_at) from private.crm_config where workspace_id=w and agency_id=a),jsonb_build_object('enabled',false,'sources','[]'::jsonb)),
 'leads',coalesce((select jsonb_agg(to_jsonb(l) order by coalesce(l.crm_updated_at,l.created_at) desc,l.id) from (select id,created_at,phone,email,score,stage,crm_assignee,crm_score_json,crm_last_source,crm_updated_at,crm_needs_human,utm_source,utm_medium,utm_campaign,utm_content,utm_term,gclid from public.leads where workspace_id=w and agency_id=a order by coalesce(crm_updated_at,created_at) desc,id limit 200)l),'[]'::jsonb),
 'alerts',coalesce((select jsonb_agg(to_jsonb(z) order by (z.acknowledged_at is null) desc,z.created_at desc,z.id) from (select id,created_at,lead_id,assigned_to,kind,acknowledged_at,acknowledged_by from public.crm_sales_alerts where workspace_id=w and agency_id=a order by (acknowledged_at is null) desc,created_at desc,id limit 100)z),'[]'::jsonb),
 'events',coalesce((select jsonb_agg(to_jsonb(e) order by e.created_at desc,e.id) from (select id,created_at,source,event_ref,lead_id,outcome,attribution,score_json from public.crm_ingest_events where workspace_id=w and agency_id=a order by created_at desc,id limit 100)e),'[]'::jsonb),
 'leadCount',(select count(*) from public.leads where workspace_id=w and agency_id=a),'pendingAlerts',(select count(*) from public.crm_sales_alerts where workspace_id=w and agency_id=a and acknowledged_at is null));
end;$$;
create function public.move_crm_lead(w uuid,lead uuid,expected text,next_stage text) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());old text;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'crm_move');return null;end if;
 if expected is null or length(expected)>80 or next_stage is null or next_stage not in ('new','contacted','qualified','proposal','won','lost') then return jsonb_build_object('outcome','invalid');end if;
 perform 1 from public.workspaces where id=w and agency_id=a for update;
 select stage into old from public.leads where id=lead and agency_id=a and workspace_id=w for update;
 if not found then return null;end if;
 if old is distinct from expected then return jsonb_build_object('outcome','conflict');end if;
 update public.leads set stage=next_stage,crm_updated_at=now() where id=lead;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'crm_stage_changed',lead,jsonb_build_object('from',old,'to',next_stage));
 return jsonb_build_object('outcome','ok');
end;$$;
create function public.ack_crm_alert(w uuid,alert uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());q public.crm_sales_alerts;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'crm_ack');return null;end if;
 select * into q from public.crm_sales_alerts where id=alert and workspace_id=w and agency_id=a for update;
 if not found then return null;end if;
 if q.acknowledged_at is not null then return jsonb_build_object('outcome','ok');end if;
 update public.crm_sales_alerts set acknowledged_by=actor,acknowledged_at=now() where id=alert;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'crm_alert_acknowledged',alert,jsonb_build_object('kind',q.kind));
 return jsonb_build_object('outcome','ok');
end;$$;
revoke all on function private.crm_phone(text),private.crm_email(text) from public,anon,authenticated;
revoke all on function public.configure_crm(uuid,text,text[]),public.ingest_crm(uuid,text,jsonb),public.list_crm(uuid),public.move_crm_lead(uuid,uuid,text,text),public.ack_crm_alert(uuid,uuid) from public,anon,authenticated;
grant execute on function public.ingest_crm(uuid,text,jsonb) to anon,authenticated;
grant execute on function public.configure_crm(uuid,text,text[]),public.list_crm(uuid),public.move_crm_lead(uuid,uuid,text,text),public.ack_crm_alert(uuid,uuid) to authenticated;
commit;
