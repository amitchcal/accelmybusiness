begin;
alter table private.workspace_access_denials drop constraint workspace_access_denials_operation_check;
alter table private.workspace_access_denials add constraint workspace_access_denials_operation_check check(operation in
 ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run','seo_read','seo_review','geo_read','geo_review','content_read','content_create','gbp_read','gbp_save','gbp_event','content_review','content_schedule','stack_review','landing_review','micro_review','compliance_review'));
create or replace function private.record_workspace_denial(w uuid, op text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if (select auth.uid()) is null or w is null or op not in ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run','seo_read','seo_review','geo_read','geo_review','content_read','content_create','gbp_read','gbp_save','gbp_event','content_review','content_schedule','stack_review','landing_review','micro_review','compliance_review') then raise exception 'invalid audit request';end if;
 if exists (select 1 from public.workspace_members m where m.workspace_id=w and m.user_id=(select auth.uid())
 and (op in ('read','economics_read') or (op='rename' and m.role in ('owner','admin'))
 or (op='economics_save' and m.role in ('owner','admin','manager'))
 or (op in ('approval_read','approval_submit','brain_read','brain_submit','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run','seo_read','geo_read','content_read','content_create','gbp_read','gbp_save','gbp_event') and m.role in ('owner','admin','manager','editor'))
 or (op in ('approval_review','approval_simulate','stack_review','landing_review','micro_review','compliance_review','seo_review','geo_review','content_review','content_schedule') and m.role in ('owner','admin','manager'))
 or (op='brain_review' and m.role='owner'))) then return;end if;
 insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation) values((select auth.uid()),w,op);
end;$$;







create or replace function private.approval_preview(action text,p jsonb) returns text
language plpgsql immutable security invoker set search_path = '' as $$
declare k text; n numeric;
begin
 if action is null or action not in ('email_broadcast','whatsapp_broadcast','publish_ad','change_budget','deploy_page','gbp_review_reply','gbp_review_request') then raise exception 'unsupported action' using errcode='22023'; end if;
 if jsonb_typeof(p) is distinct from 'object' then raise exception 'invalid payload' using errcode='22023'; end if;
 if (select count(*) from jsonb_object_keys(p))<>3 or not(p ?& array['targetRef','before','after'])
 or jsonb_typeof(p->'targetRef') is distinct from 'string' or p->>'targetRef' !~ '^[a-zA-Z0-9_:-]{1,80}$'
 then raise exception 'invalid payload' using errcode='22023'; end if;
 if action='change_budget' then
   foreach k in array array['before','after'] loop
     if jsonb_typeof(p->k) is distinct from 'number' then raise exception 'invalid budget' using errcode='22023'; end if;
     n=(p->>k)::numeric;
     if n<0 or n>5000000000 or n<>trunc(n) then raise exception 'invalid budget' using errcode='22023'; end if;
   end loop;
 else
   if jsonb_typeof(p->'before') is distinct from 'string' or jsonb_typeof(p->'after') is distinct from 'string'
   or char_length(p->>'before')>4000 or char_length(p->>'after')>4000 or char_length(btrim(p->>'after'))=0
   then raise exception 'invalid proposed change' using errcode='22023'; end if;
 end if;
 return 'Target: '||(p->>'targetRef')||E'\nBefore: '||(p->>'before')||E'\nAfter: '||(p->>'after')||case when action='change_budget' then E'\nCurrency: INR (paise)' else '' end;
end;
$$;
create or replace function public.submit_workspace_approval(w uuid,request_key_arg uuid,required boolean,action text,p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a uuid; actor uuid:=(select auth.uid()); preview text; h text; q public.approval_queue; inserted boolean;
begin
 if actor is null then raise exception 'authentication required' using errcode='42501'; end if;
 select m.agency_id into a from public.workspace_members m where m.workspace_id=w and m.user_id=actor and m.role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'approval_submit');return null;end if;
 if required is distinct from true or request_key_arg is null then raise exception 'approval required' using errcode='22023';end if;
 if action in ('gbp_review_reply','gbp_review_request') then raise exception 'use GBP event workflow' using errcode='22023';end if;
 preview=private.approval_preview(action,p);h=private.approval_hash(action,p,preview);
 insert into public.approval_queue(agency_id,workspace_id,request_key,approval_version,action_type,payload_json,diff_preview,payload_hash,requested_by)
 values(a,w,request_key_arg,1,action,p,preview,h,actor) on conflict(workspace_id,request_key) do nothing returning * into q;
 inserted=found;
 if not inserted then
   select * into q from public.approval_queue where workspace_id=w and request_key=request_key_arg;
   if not found or q.requested_by is distinct from actor or q.payload_hash is distinct from h then return jsonb_build_object('outcome','conflict');end if;
 else
   insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata)
   values(a,w,actor,'approval_submitted',q.id,jsonb_build_object('payload_hash',h));
 end if;
 return jsonb_build_object('outcome','ok','entry',private.approval_entry(q));
end;
$$;

create or replace function public.decide_workspace_approval(w uuid,approval_id uuid,operation text,expected_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a uuid; actor uuid:=(select auth.uid()); q public.approval_queue; op text; event text; receipt text;
begin
 if actor is null then raise exception 'authentication required' using errcode='42501';end if;
 if operation is null or operation not in ('approve','reject','simulate') or expected_hash is null or expected_hash !~ '^[a-f0-9]{64}$' then raise exception 'invalid decision' using errcode='22023';end if;
 op=case when operation='simulate' then 'approval_simulate' else 'approval_review' end;
 select m.agency_id into a from public.workspace_members m where m.workspace_id=w and m.user_id=actor and m.role in ('owner','admin','manager') for share;
 if not found then
   insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,op,approval_id);return null;
 end if;
 select * into q from public.approval_queue where id=approval_id and workspace_id=w and agency_id=a and approval_version=1 for update;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,op,approval_id);return null;end if;
 if q.action_type in ('gbp_review_reply','gbp_review_request') and not exists(select 1 from public.workspace_members where workspace_id=w and user_id=actor and role='owner') then
 insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,op,approval_id);return null;end if;
 if q.payload_hash is distinct from expected_hash or q.payload_hash is distinct from private.approval_hash(q.action_type,q.payload_json,q.diff_preview)
 or ((operation in ('approve','reject') and q.status<>'pending') or (operation='simulate' and q.status<>'approved')) then return jsonb_build_object('outcome','conflict');end if;
 if operation='simulate' then
   receipt='SIMULATED:'||q.id::text||':'||q.payload_hash;
   update public.approval_queue set status='simulated',simulated_by=actor,simulated_at=now(),simulation_receipt=receipt where id=q.id returning * into q;
   event='approval_simulated';
 else
   update public.approval_queue set status=case when operation='approve' then 'approved' else 'rejected' end,reviewed_by=actor,reviewed_at=now() where id=q.id returning * into q;
   event=case when operation='approve' then 'approval_approved' else 'approval_rejected' end;
 end if;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,event,q.id,jsonb_build_object('payload_hash',q.payload_hash,'execution_mode',case when operation='simulate' then 'simulation_only' else null end));
 return jsonb_build_object('outcome','ok','entry',private.approval_entry(q));
end;
$$;
-- Local, manually observed GBP evidence. Never contacts Google or a customer.
create function private.gbp_string(v jsonb,n integer,required boolean default false) returns boolean language sql immutable set search_path='' as $$
 select coalesce(jsonb_typeof(v)='string' and char_length(v#>>'{}')<=n and (not required or btrim(v#>>'{}')<>'') and (v#>>'{}')!~ '[[:cntrl:]]',false)
$$;
create function private.gbp_link(t text) returns boolean language sql immutable set search_path='' as $$
 select coalesce(t~ '^https://g[.]page/(r/)?[A-Za-z0-9_-]{1,100}/review$' or t~ '^https://search[.]google[.]com/local/writereview[?]placeid=[A-Za-z0-9_-]{1,200}$',false)
$$;
create function private.gbp_nap(v jsonb,mode text) returns boolean language sql immutable set search_path='' as $$
 select private.gbp_string(v->'name',180) and private.gbp_string(v->'address',400) and private.gbp_string(v->'phone',20) and (v->>'phone'='' or v->>'phone'~ '^\+[1-9][0-9]{6,14}$') and (mode<>'service_area' or v->>'address'='')
$$;
create function private.gbp_profile_validate(x jsonb) returns void language plpgsql stable set search_path='' as $$
declare v jsonb; d text;
begin
 if jsonb_typeof(x) is distinct from 'object' or not(x ?& array['mode','name','address','phone','description','services','qa','directories','photos','reviewLink','publicOnly']) or (select count(*) from jsonb_object_keys(x))<>11 or x->'publicOnly' is distinct from 'true'::jsonb or x->>'mode' not in ('storefront','service_area') or x->>'mode' is null or not private.gbp_nap(x,x->>'mode') or not private.gbp_string(x->'description',750) or x->>'description'~* '(https?://|www[.]|<[^>]+>)' or not private.gbp_string(x->'reviewLink',300) or (x->>'reviewLink'<>'' and not private.gbp_link(x->>'reviewLink')) then raise exception 'invalid profile';end if;
 if jsonb_typeof(x->'services') is distinct from 'array' or jsonb_array_length(x->'services')>30 or jsonb_typeof(x->'qa') is distinct from 'array' or jsonb_array_length(x->'qa')>30 or jsonb_typeof(x->'directories') is distinct from 'array' or jsonb_array_length(x->'directories')>30 or jsonb_typeof(x->'photos') is distinct from 'array' or jsonb_array_length(x->'photos')>120 then raise exception 'invalid lists';end if;
 for v in select value from jsonb_array_elements(x->'services') loop
 if not private.gbp_string(v,160,true) then raise exception 'invalid service';end if;end loop;
 for v in select value from jsonb_array_elements(x->'qa') loop
 if jsonb_typeof(v) is distinct from 'object' or not(v ?& array['question','answer']) or (select count(*) from jsonb_object_keys(v))<>2 or not private.gbp_string(v->'question',220,true) or not private.gbp_string(v->'answer',500,true) then raise exception 'invalid Q&A';end if;end loop;
 for v in select value from jsonb_array_elements(x->'directories') loop
 if jsonb_typeof(v) is distinct from 'object' or not(v ?& array['directory','name','address','phone']) or (select count(*) from jsonb_object_keys(v))<>4 or not private.gbp_string(v->'directory',120,true) or not private.gbp_nap(v,'storefront') then raise exception 'invalid directory';end if;end loop;
 if (select count(distinct lower(btrim(value->>'directory'))) from jsonb_array_elements(x->'directories'))<>jsonb_array_length(x->'directories') then raise exception 'duplicate directory';end if;
 for v in select value from jsonb_array_elements(x->'photos') loop
 d=v#>>'{}';if jsonb_typeof(v) is distinct from 'string' or d!~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or d::date::text<>d or d::date>(now() at time zone 'Asia/Kolkata')::date then raise exception 'invalid photo log date';end if;end loop;
 if (select count(distinct value) from jsonb_array_elements(x->'photos'))<>jsonb_array_length(x->'photos') then raise exception 'duplicate photo date';end if;
end;$$;
create function private.gbp_normal(t text) returns text language sql immutable set search_path='' as $$select lower(btrim(regexp_replace(t,'[[:space:]]+',' ','g')))$$;
create function private.gbp_score(x jsonb) returns jsonb language plpgsql stable set search_path='' as $$
declare nap boolean;dirs jsonb;checks jsonb;month text:=to_char(now() at time zone 'Asia/Kolkata','YYYY-MM');n integer;
begin
 nap=btrim(x->>'name')<>'' and x->>'phone'<>'' and (x->>'mode'='service_area' or btrim(x->>'address')<>'');
 select coalesce(jsonb_agg(jsonb_build_object('directory',v->>'directory','status',case when not nap or btrim(v->>'name')='' or v->>'phone'='' or (x->>'mode'='storefront' and btrim(v->>'address')='') then 'unknown' when private.gbp_normal(v->>'name')=private.gbp_normal(x->>'name') and private.gbp_normal(v->>'address')=private.gbp_normal(x->>'address') and v->>'phone'=x->>'phone' then 'match' else 'mismatch' end) order by ord),'[]') into dirs from jsonb_array_elements(x->'directories') with ordinality q(v,ord);
 checks=jsonb_build_object('nap',nap,'description',btrim(x->>'description')<>'','services',jsonb_array_length(x->'services')>0,'qa',jsonb_array_length(x->'qa')>0,'monthlyPhoto',exists(select 1 from jsonb_array_elements_text(x->'photos')d where left(d,7)=month),'reviewLink',private.gbp_link(x->>'reviewLink'),'directoryConsistency',jsonb_array_length(dirs)>0 and not exists(select 1 from jsonb_array_elements(dirs)v where v->>'status'<>'match'));
 select count(*) into n from jsonb_each(checks) where value='true'::jsonb;
 return jsonb_build_object('checks',checks,'completed',n,'total',7,'month',month,'directories',dirs,'manualEvidence',true);
end;$$;
create table public.gbp_profiles(
 id uuid primary key default gen_random_uuid(),agency_id uuid not null,workspace_id uuid not null,created_by uuid not null references auth.users(id),created_at timestamptz not null default now(),
 version integer not null check(version>0),request_key uuid not null,input_json jsonb not null,payload_hash text not null check(payload_hash~'^[a-f0-9]{64}$'),
 unique(agency_id,workspace_id,id),unique(workspace_id,version),unique(workspace_id,request_key),foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id)
);
create table public.gbp_events(
 id uuid primary key default gen_random_uuid(),agency_id uuid not null,workspace_id uuid not null,created_by uuid not null references auth.users(id),created_at timestamptz not null default now(),
 profile_id uuid not null,event_kind text not null check(event_kind in ('job','review')),event_ref text not null,request_key uuid not null,input_json jsonb not null,
 draft text,blocked_reason text,approval_id uuid,payload_hash text not null check(payload_hash~'^[a-f0-9]{64}$'),
 unique(workspace_id,request_key),unique(workspace_id,event_kind,event_ref),unique(approval_id),
 foreign key(agency_id,workspace_id,profile_id) references public.gbp_profiles(agency_id,workspace_id,id),
 foreign key(agency_id,workspace_id,approval_id) references public.approval_queue(agency_id,workspace_id,id),
 check((draft is not null and approval_id is not null and blocked_reason is null) or (draft is null and approval_id is null and blocked_reason is not null))
);
alter table public.gbp_profiles enable row level security;
alter table public.gbp_events enable row level security;
revoke all on public.gbp_profiles,public.gbp_events from public,anon,authenticated;
grant select on public.gbp_profiles,public.gbp_events to authenticated;
create policy gbp_profiles_read on public.gbp_profiles for select to authenticated using(private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));
create policy gbp_events_read on public.gbp_events for select to authenticated using(private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));
create function private.gbp_immutable() returns trigger language plpgsql set search_path='' as $$begin raise exception 'GBP record immutable';end;$$;
create trigger gbp_profile_immutable before update or delete on public.gbp_profiles for each row execute function private.gbp_immutable();
create trigger gbp_event_immutable before update or delete on public.gbp_events for each row execute function private.gbp_immutable();
create function public.list_gbp(w uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r jsonb;
begin
 select jsonb_build_object('workspaceName',x.name,'role',x.role,'profile',(select to_jsonb(p)||jsonb_build_object('score',private.gbp_score(p.input_json)) from public.gbp_profiles p where p.workspace_id=w and p.agency_id=x.agency_id order by version desc limit 1),
 'events',coalesce((select jsonb_agg(to_jsonb(e)||jsonb_build_object('approvalStatus',q.status) order by e.created_at desc,e.id) from (select * from public.gbp_events where workspace_id=w and agency_id=x.agency_id order by created_at desc,id limit 100)e left join public.approval_queue q on q.id=e.approval_id and q.workspace_id=w and q.agency_id=x.agency_id),'[]'::jsonb)) into r from public.list_my_workspaces() x where x.id=w and x.role in ('owner','admin','manager','editor');
 if r is null then perform private.record_workspace_denial(w,'gbp_read');end if;return r;
end;$$;
create function public.save_gbp_profile(w uuid,k uuid,expected text,x jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());p public.gbp_profiles;v integer;h text;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'gbp_save');return null;end if;
 if k is null then return jsonb_build_object('outcome','invalid');end if;
 begin perform private.gbp_profile_validate(x);exception when others then return jsonb_build_object('outcome','invalid');end;
 perform 1 from public.workspaces where id=w and agency_id=a for update;
 select * into p from public.gbp_profiles where workspace_id=w and agency_id=a and request_key=k;
 if found then return jsonb_build_object('outcome',case when p.input_json=x and p.created_by=actor then 'ok' else 'conflict' end);end if;
 select * into p from public.gbp_profiles where workspace_id=w and agency_id=a order by version desc limit 1;
 if p.payload_hash is distinct from expected then return jsonb_build_object('outcome','conflict');end if;
 v=coalesce(p.version,0)+1;h=private.stack_hash(jsonb_build_object('version',v,'workspace',w,'input',x));
 insert into public.gbp_profiles(agency_id,workspace_id,created_by,version,request_key,input_json,payload_hash) values(a,w,actor,v,k,x,h) returning * into p;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'gbp_profile_saved',p.id,jsonb_build_object('payload_hash',h,'version',v));
 return jsonb_build_object('outcome','ok');
end;$$;
create function public.log_gbp_event(w uuid,k uuid,expected text,x jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());p public.gbp_profiles;e public.gbp_events;q public.approval_queue;kind text;ref text;draft_text text;reason text;payload jsonb;preview text;action text;h text;rating integer;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'gbp_event');return null;end if;
 if k is null or jsonb_typeof(x) is distinct from 'object' or not(x ?& array['kind','ref','rating','topic','optIn','consentRef']) or (select count(*) from jsonb_object_keys(x))<>6 or not private.gbp_string(x->'ref',64,true) or x->>'ref'!~ '^[A-Za-z][A-Za-z0-9_-]{0,63}$' or x->>'ref'~ '[0-9]{10,}' or jsonb_typeof(x->'optIn') is distinct from 'boolean' or not private.gbp_string(x->'consentRef',64) or not private.gbp_string(x->'topic',30) then return jsonb_build_object('outcome','invalid');end if;
 kind=x->>'kind';ref=x->>'ref';
 if kind='job' then
 if x->'rating' is distinct from 'null'::jsonb or x->>'topic'<>'' or (x->'optIn'='true'::jsonb and (x->>'consentRef'!~ '^[A-Za-z][A-Za-z0-9_-]{0,63}$' or x->>'consentRef'~ '[0-9]{10,}')) or (x->'optIn'='false'::jsonb and x->>'consentRef'<>'') then return jsonb_build_object('outcome','invalid');end if;
 elsif kind='review' then
 if jsonb_typeof(x->'rating') is distinct from 'number' or x->>'rating'!~ '^[1-5]$' or x->>'topic' not in ('general','service','communication','timeliness','quality','value') or x->'optIn' is distinct from 'false'::jsonb or x->>'consentRef'<>'' then return jsonb_build_object('outcome','invalid');end if;rating=(x->>'rating')::integer;
 else return jsonb_build_object('outcome','invalid');end if;
 perform 1 from public.workspaces where id=w and agency_id=a for update;
 select * into e from public.gbp_events where workspace_id=w and agency_id=a and (request_key=k or (event_kind=kind and event_ref=ref)) order by (request_key=k) desc limit 1;
 if found then return jsonb_build_object('outcome',case when e.input_json=x and e.created_by=actor then 'ok' else 'conflict' end);end if;
 select * into p from public.gbp_profiles where workspace_id=w and agency_id=a order by version desc limit 1;
 if not found or p.payload_hash is distinct from expected then return jsonb_build_object('outcome','conflict');end if;
 e.id=gen_random_uuid();
 if kind='job' then
 if x->'optIn'='false'::jsonb then reason='No recorded opt-in';
 elsif not private.gbp_link(p.input_json->>'reviewLink') then reason='Missing supported Google review link';
 else action='gbp_review_request';draft_text='Thank you for choosing our business. If you would like to share your honest experience, you can leave a Google review here: '||(p.input_json->>'reviewLink')||E'\nYour feedback is optional.';end if;
 else
 action='gbp_review_reply';
 draft_text=case when rating>=4 then 'Thank you for sharing your feedback. We appreciate you taking the time to tell us about your experience.' when rating=3 then 'Thank you for taking the time to share your feedback. We appreciate your perspective and welcome any additional details.' else 'Thank you for sharing your experience. We are sorry to hear that it did not meet your expectations. Please contact our business through its official channels if you would like to discuss your concerns.' end;
 if x->>'topic'<>'general' then draft_text=draft_text||' We appreciate your feedback about '||(x->>'topic')||'.';end if;
 end if;
 if draft_text is not null then
 payload=jsonb_build_object('targetRef','gbp:'||e.id::text,'before','Profile v'||p.version||' | '||p.payload_hash||' | '||kind||' '||ref||case when kind='job' then ' | Consent reference: '||(x->>'consentRef') else ' | Rating: '||rating end,'after',draft_text);
 preview=private.approval_preview(action,payload);h=private.approval_hash(action,payload,preview);
 insert into public.approval_queue(agency_id,workspace_id,request_key,approval_version,action_type,payload_json,diff_preview,payload_hash,requested_by) values(a,w,e.id,1,action,payload,preview,h,actor) returning * into q;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'approval_submitted',q.id,jsonb_build_object('payload_hash',h,'source','gbp'));
 end if;
 h=private.stack_hash(jsonb_build_object('profileHash',p.payload_hash,'input',x,'draft',draft_text,'reason',reason,'approvalId',q.id));
 insert into public.gbp_events(id,agency_id,workspace_id,created_by,profile_id,event_kind,event_ref,request_key,input_json,draft,blocked_reason,approval_id,payload_hash) values(e.id,a,w,actor,p.id,kind,ref,k,x,draft_text,reason,q.id,h);
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'gbp_event_logged',e.id,jsonb_build_object('payload_hash',h,'outbound',false));
 return jsonb_build_object('outcome','ok');
end;$$;
revoke all on function private.gbp_string(jsonb,integer,boolean),private.gbp_link(text),private.gbp_nap(jsonb,text),private.gbp_profile_validate(jsonb),private.gbp_normal(text),private.gbp_score(jsonb),private.gbp_immutable() from public,anon,authenticated;
grant execute on function private.gbp_score(jsonb),private.gbp_normal(text),private.gbp_link(text) to authenticated;
revoke all on function public.list_gbp(uuid),public.save_gbp_profile(uuid,uuid,text,jsonb),public.log_gbp_event(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.list_gbp(uuid),public.save_gbp_profile(uuid,uuid,text,jsonb),public.log_gbp_event(uuid,uuid,text,jsonb) to authenticated;
commit;
