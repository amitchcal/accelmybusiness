begin;
alter table private.workspace_access_denials drop constraint workspace_access_denials_operation_check;
alter table private.workspace_access_denials add constraint workspace_access_denials_operation_check check(operation in
 ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run','seo_read','seo_review','geo_read','geo_review','content_read','content_create','gbp_read','gbp_save','gbp_event','crm_read','crm_move','crm_config','crm_ack','drip_read','drip_write','drip_review','payment_read','payment_owner','workflow_read','workflow_write','workflow_owner','content_review','content_schedule','stack_review','landing_review','micro_review','compliance_review'));
create or replace function private.record_workspace_denial(w uuid, op text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if (select auth.uid()) is null or w is null or op not in ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run','seo_read','seo_review','geo_read','geo_review','content_read','content_create','gbp_read','gbp_save','gbp_event','crm_read','crm_move','crm_config','crm_ack','drip_read','drip_write','drip_review','payment_read','payment_owner','workflow_read','workflow_write','workflow_owner','content_review','content_schedule','stack_review','landing_review','micro_review','compliance_review') then raise exception 'invalid audit request';end if;
 if exists (select 1 from public.workspace_members m where m.workspace_id=w and m.user_id=(select auth.uid())
 and (op in ('read','economics_read') or (op='rename' and m.role in ('owner','admin'))
 or (op='economics_save' and m.role in ('owner','admin','manager'))
 or (op in ('approval_read','approval_submit','brain_read','brain_submit','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run','seo_read','geo_read','content_read','content_create','gbp_read','gbp_save','gbp_event','crm_read','crm_move','crm_ack','drip_read','drip_write','payment_read','workflow_read','workflow_write') and m.role in ('owner','admin','manager','editor'))
 or (op in ('approval_review','approval_simulate','stack_review','landing_review','micro_review','compliance_review','seo_review','geo_review','content_review','content_schedule') and m.role in ('owner','admin','manager'))
 or (op in ('brain_review','crm_config','drip_review','payment_owner','workflow_owner') and m.role='owner'))) then return;end if;
 insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation) values((select auth.uid()),w,op);
end;$$;







-- US-7.4/8.1/8.2: sandbox-only orchestration, fixed prompt observations and immutable report drafts.
create table private.workflow_vault (
 agency_id uuid not null,workspace_id uuid primary key,
 envelope text not null check(length(envelope) between 50 and 8192 and envelope ~ '^v1\.[a-f0-9]{24}\.[a-f0-9]{32}\.[a-f0-9]+$'),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id)
);
alter table private.workflow_vault enable row level security;
revoke all on private.workflow_vault from public,anon,authenticated;
create table public.workflow_runs(
 id uuid primary key default gen_random_uuid(),agency_id uuid not null,workspace_id uuid not null,
 created_at timestamptz not null default now(),request_key uuid not null,
 workflow text not null check(workflow in ('lead_to_whatsapp','qualified_lead_to_capi','morning_report','error_monitor')),
 outcome text not null check(outcome in ('simulated','failed')),node_name text,
 error_id uuid, alert_draft jsonb,
 unique(agency_id,workspace_id,id),unique(workspace_id,request_key),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 foreign key(agency_id,workspace_id,error_id) references public.automation_error_logs(agency_id,workspace_id,id),
 check((outcome='failed' and node_name is not null and error_id is not null and alert_draft is not null) or (outcome='simulated' and node_name is null and error_id is null and alert_draft is null))
);
create table public.citation_prompt_sets(
 id uuid primary key default gen_random_uuid(),agency_id uuid not null,workspace_id uuid not null unique,
 created_at timestamptz not null default now(),brand text not null,competitors jsonb not null,prompts jsonb not null,
 unique(agency_id,workspace_id,id),foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id)
);
create table public.citation_observations(
 id uuid primary key default gen_random_uuid(),agency_id uuid not null,workspace_id uuid not null,
 created_at timestamptz not null default now(),set_id uuid not null,month date not null check(extract(day from month)=1),
 platform text not null check(platform in ('chatgpt','gemini','perplexity','copilot')),results jsonb not null,
 unique(agency_id,workspace_id,id),unique(workspace_id,set_id,month,platform),
 foreign key(agency_id,workspace_id,set_id) references public.citation_prompt_sets(agency_id,workspace_id,id)
);
create table public.business_report_drafts(
 id uuid primary key default gen_random_uuid(),agency_id uuid not null,workspace_id uuid not null,
 created_at timestamptz not null default now(),request_key uuid not null,kind text not null check(kind in ('daily','monthly')),
 period date not null,inputs jsonb not null,metrics jsonb not null,
 unique(agency_id,workspace_id,id),unique(workspace_id,request_key),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id)
);
do $$declare t text;begin
 foreach t in array array['workflow_runs','citation_prompt_sets','citation_observations','business_report_drafts'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy internal_read on public.%I for select to authenticated using (private.workspace_role_for(agency_id,workspace_id) in (''owner'',''admin'',''manager'',''editor''))',t);
 end loop;
end $$;
create function private.workflow_text(v jsonb,n int) returns boolean language sql immutable set search_path='' as $$
 select coalesce(jsonb_typeof(v)='string' and length(btrim(v#>>'{}')) between 1 and n and not private.content_private(v#>>'{}') and (v#>>'{}') !~ '[[:cntrl:]]',false)
$$;
create function private.workflow_texts(v jsonb,lo int,hi int,n int) returns boolean language plpgsql immutable set search_path='' as $$
begin
 return jsonb_typeof(v)='array' and jsonb_array_length(v) between lo and hi
 and not exists(select 1 from jsonb_array_elements(v) a where not private.workflow_text(a,n))
 and (select count(distinct lower(btrim(a#>>'{}'))) from jsonb_array_elements(v) a)=jsonb_array_length(v);
exception when others then return false;end;$$;
create function private.workflow_member(w uuid,own boolean default false) returns uuid language plpgsql security definer set search_path='' as $$
declare a uuid;begin
 select agency_id into a from public.list_my_workspaces() where id=w and role in ('owner','admin','manager','editor') and (not own or role='owner');
 if a is null then perform private.record_workspace_denial(w,case when own then 'workflow_owner' else 'workflow_write' end);end if;return a;
end;$$;
create function public.workflow_save_vault(w uuid,e text) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=private.workflow_member(w,true);begin
 if a is null then return null;end if;
 if e is null or length(e) not between 50 and 8192 or e !~ '^v1\.[a-f0-9]{24}\.[a-f0-9]{32}\.[a-f0-9]+$' then return '{"outcome":"invalid"}';end if;
 insert into private.workflow_vault values(a,w,e) on conflict(workspace_id) do update set envelope=excluded.envelope;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type) values(a,w,auth.uid(),'workflow_vault_configured');
 return '{"outcome":"ok"}';
end;$$;
create function public.workflow_simulate(w uuid,k uuid,f text,n text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=private.workflow_member(w);r public.workflow_runs;err uuid;draft jsonb;begin
 if a is null then return null;end if;
 if k is null or f is null or f not in ('lead_to_whatsapp','qualified_lead_to_capi','morning_report','error_monitor') or (n is not null and (not private.workflow_text(to_jsonb(n),80) or n !~ '^[A-Za-z0-9 _.-]+$')) then return '{"outcome":"invalid"}';end if;
 perform pg_advisory_xact_lock(hashtext(w::text));
 select * into r from public.workflow_runs where workspace_id=w and request_key=k;
 if found then return jsonb_build_object('outcome',case when r.workflow=f and r.node_name is not distinct from n then 'ok' else 'conflict' end,'id',r.id);end if;
 if n is not null then
 insert into public.automation_error_logs(agency_id,workspace_id,workflow_name,node_name,error_message) values(a,w,f,n,'Sandbox node failure; raw provider error intentionally excluded') returning id into err;
 draft:=jsonb_build_object('channels',jsonb_build_array('telegram','whatsapp'),'workflow',f,'node',n,'timestampIST',to_char(now() at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI:SS')||' IST','status','draft_only');
 end if;
 insert into public.workflow_runs(agency_id,workspace_id,request_key,workflow,outcome,node_name,error_id,alert_draft) values(a,w,k,f,case when n is null then 'simulated' else 'failed' end,n,err,draft) returning * into r;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id) values(a,w,auth.uid(),'workflow_sandbox_run',r.id);
 return jsonb_build_object('outcome','ok','id',r.id);
end;$$;
create function public.citation_save_set(w uuid,b text,c jsonb,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=private.workflow_member(w);r public.citation_prompt_sets;begin
 if a is null then return null;end if;
 if not private.workflow_text(to_jsonb(b),100) or not private.workflow_texts(c,1,5,100) or not private.workflow_texts(p,20,30,500) or exists(select 1 from jsonb_array_elements_text(c) s where lower(btrim(s))=lower(btrim(b))) then return '{"outcome":"invalid"}';end if;
 insert into public.citation_prompt_sets(agency_id,workspace_id,brand,competitors,prompts) values(a,w,b,c,p) on conflict(workspace_id) do nothing returning * into r;
 if not found then return '{"outcome":"conflict"}';end if;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id) values(a,w,auth.uid(),'citation_prompt_set_created',r.id);
 return '{"outcome":"ok"}';
end;$$;
create function public.citation_record(w uuid,m date,f text,x jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=private.workflow_member(w);s public.citation_prompt_sets;r public.citation_observations;v jsonb;z jsonb;idx int:=0;begin
 if a is null then return null;end if;
 select * into s from public.citation_prompt_sets where workspace_id=w and agency_id=a;
 if not found or m is null or extract(day from m)<>1 or m<date '2000-01-01' or m>date_trunc('month',now() at time zone 'Asia/Kolkata')::date or f is null or f not in ('chatgpt','gemini','perplexity','copilot') or jsonb_typeof(x) is distinct from 'array' or jsonb_array_length(x)<>jsonb_array_length(s.prompts) or octet_length(x::text)>100000 then return '{"outcome":"invalid"}';end if;
 for v in select value from jsonb_array_elements(x) loop
 idx:=idx+1;
 if jsonb_typeof(v) is distinct from 'object' or not v ?& array['promptIndex','brands','cited','sources'] or (select count(*) from jsonb_object_keys(v))<>4 or v->'promptIndex'<>to_jsonb(idx) or not private.workflow_texts(v->'brands',0,6,100) or jsonb_typeof(v->'cited') is distinct from 'boolean' or jsonb_typeof(v->'sources') is distinct from 'array' or jsonb_array_length(v->'sources')>10 or exists(select 1 from jsonb_array_elements(v->'brands') j where j<>to_jsonb(s.brand) and not s.competitors @> jsonb_build_array(j)) or (v->'cited'='true'::jsonb and not v->'brands' @> jsonb_build_array(s.brand)) then return '{"outcome":"invalid"}';end if;
 for z in select value from jsonb_array_elements(v->'sources') loop
 if jsonb_typeof(z) is distinct from 'object' or not z ?& array['url','kind'] or (select count(*) from jsonb_object_keys(z))<>2 or not private.workflow_text(z->'url',500) or z->>'url' !~ '^https://[A-Za-z0-9.-]+(/[A-Za-z0-9._~/%-]*)?$' or z->>'kind' not in ('listicle','reddit','review','other') then return '{"outcome":"invalid"}';end if;
 end loop;
 if (select count(distinct lower(j->>'url')) from jsonb_array_elements(v->'sources') j)<>jsonb_array_length(v->'sources') then return '{"outcome":"invalid"}';end if;
 end loop;
 insert into public.citation_observations(agency_id,workspace_id,set_id,month,platform,results) values(a,w,s.id,m,f,x) on conflict(workspace_id,set_id,month,platform) do nothing returning * into r;
 if not found then select * into r from public.citation_observations where workspace_id=w and set_id=s.id and month=m and platform=f;return jsonb_build_object('outcome',case when r.results=x then 'ok' else 'conflict' end);end if;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id) values(a,w,auth.uid(),'citation_observation_recorded',r.id);
 return '{"outcome":"ok"}';
end;$$;
-- Report intervals follow Asia/Kolkata. Amounts are actual stored sandbox paise, never inferred.
create function private.workflow_metrics(w uuid,a uuid,d date,k text) returns jsonb language sql stable set search_path='' as $$
 with bounds as (select (case when k='daily' then d-1 else d end)::timestamp at time zone 'Asia/Kolkata' as lo,
 (case when k='daily' then d::timestamp else (d+interval '1 month')::timestamp end) at time zone 'Asia/Kolkata' as hi)
 select jsonb_build_object(
 'newLeads',(select count(*) from public.leads,bounds where workspace_id=w and agency_id=a and created_at>=lo and created_at<hi),
 'hotLeadsNow',(select count(*) from public.leads where workspace_id=w and agency_id=a and score='hot' and stage not in ('won','lost')),
 'followUpsDueNow',(select count(*) from public.drip_sequences where workspace_id=w and agency_id=a and status='active' and next_due_at<=now()),
 'testRevenuePaise',coalesce((select sum(amount_paise) from public.payments,bounds where workspace_id=w and agency_id=a and payment_mode='test' and status='paid' and captured_at>=lo and captured_at<hi),0),
 'testCaptures',(select count(*) from public.payments,bounds where workspace_id=w and agency_id=a and payment_mode='test' and status='paid' and captured_at>=lo and captured_at<hi),
 'pendingTestPaiseNow',coalesce((select sum(amount_paise) from public.payments where workspace_id=w and agency_id=a and payment_mode='test' and status='pending'),0),
 'failedWorkflows',(select count(*) from public.automation_error_logs,bounds where workspace_id=w and agency_id=a and created_at>=lo and created_at<hi),
 'adRows',(select count(*) from public.ad_metrics_daily,bounds where workspace_id=w and agency_id=a and metric_date>=(lo at time zone 'Asia/Kolkata')::date and metric_date<(hi at time zone 'Asia/Kolkata')::date),
 'adSpendPaise',(select sum(spend*100) from public.ad_metrics_daily,bounds where workspace_id=w and agency_id=a and metric_date>=(lo at time zone 'Asia/Kolkata')::date and metric_date<(hi at time zone 'Asia/Kolkata')::date),
 'adClicks',(select sum(clicks) from public.ad_metrics_daily,bounds where workspace_id=w and agency_id=a and metric_date>=(lo at time zone 'Asia/Kolkata')::date and metric_date<(hi at time zone 'Asia/Kolkata')::date),
 'adLeads',(select sum(leads) from public.ad_metrics_daily,bounds where workspace_id=w and agency_id=a and metric_date>=(lo at time zone 'Asia/Kolkata')::date and metric_date<(hi at time zone 'Asia/Kolkata')::date),
 'seoAudits',(select count(*) from public.seo_geo_audits,bounds where workspace_id=w and agency_id=a and created_at>=lo and created_at<hi),
 'asOf',now(),'mode','sandbox')
$$;
create function public.report_generate(w uuid,k uuid,f text,d date,x jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=private.workflow_member(w);r public.business_report_drafts;m jsonb;begin
 if a is null then return null;end if;
 if k is null or f is null or f not in ('daily','monthly') or d is null or d<date '2000-01-01' or d>(now() at time zone 'Asia/Kolkata')::date or (f='monthly' and extract(day from d)<>1) or jsonb_typeof(x) is distinct from 'object' or not x ?& array['gstPaise','ga4AiSessions','learning','actions','clientNeeds'] or (select count(*) from jsonb_object_keys(x))<>5 or not (x->'gstPaise'='null'::jsonb or (jsonb_typeof(x->'gstPaise')='number' and x->>'gstPaise'~'^[0-9]{1,12}$')) or not (x->'ga4AiSessions'='null'::jsonb or (jsonb_typeof(x->'ga4AiSessions')='number' and x->>'ga4AiSessions'~'^[0-9]{1,9}$')) or not private.workflow_texts(x->'learning',0,3,300) or not private.workflow_texts(x->'actions',case when f='monthly' then 3 else 0 end,3,300) or not private.workflow_texts(x->'clientNeeds',0,3,300) then return '{"outcome":"invalid"}';end if;
 m:=private.workflow_metrics(w,a,d,f);
 insert into public.business_report_drafts(agency_id,workspace_id,request_key,kind,period,inputs,metrics) values(a,w,k,f,d,x,m) on conflict(workspace_id,request_key) do nothing returning * into r;
 if not found then select * into r from public.business_report_drafts where workspace_id=w and request_key=k;return jsonb_build_object('outcome',case when r.kind=f and r.period=d and r.inputs=x then 'ok' else 'conflict' end,'id',r.id);end if;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id) values(a,w,auth.uid(),'business_report_draft_created',r.id);
 return jsonb_build_object('outcome','ok','id',r.id);
end;$$;
create function public.workflow_dashboard(w uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=private.workflow_member(w);r jsonb;begin
 if a is null then return null;end if;
 select jsonb_build_object('workspaceName',x.name,'role',x.role,'vaultConfigured',exists(select 1 from private.workflow_vault where workspace_id=w),
 'runs',coalesce((select jsonb_agg(to_jsonb(t) order by created_at desc) from (select * from public.workflow_runs where workspace_id=w and agency_id=a order by created_at desc limit 100)t),'[]'::jsonb),
 'promptSet',(select to_jsonb(s) from public.citation_prompt_sets s where workspace_id=w and agency_id=a),
 'observations',coalesce((select jsonb_agg(to_jsonb(t) order by month,platform) from public.citation_observations t where workspace_id=w and agency_id=a),'[]'::jsonb),
 'reports',coalesce((select jsonb_agg(to_jsonb(t) order by created_at desc) from (select * from public.business_report_drafts where workspace_id=w and agency_id=a order by created_at desc limit 50)t),'[]'::jsonb))
 into r from public.list_my_workspaces() x where x.id=w;return r;
end;$$;
create function public.workflow_summary(w uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=private.workflow_member(w);begin
 if a is null then return null;end if;
 return private.workflow_metrics(w,a,(now() at time zone 'Asia/Kolkata')::date,'daily');
end;$$;
revoke all on function private.workflow_text(jsonb,int),private.workflow_texts(jsonb,int,int,int),private.workflow_member(uuid,boolean),private.workflow_metrics(uuid,uuid,date,text) from public,anon,authenticated;
revoke all on function public.workflow_save_vault(uuid,text),public.workflow_simulate(uuid,uuid,text,text),public.citation_save_set(uuid,text,jsonb,jsonb),public.citation_record(uuid,date,text,jsonb),public.report_generate(uuid,uuid,text,date,jsonb),public.workflow_dashboard(uuid),public.workflow_summary(uuid) from public,anon,authenticated;
grant execute on function public.workflow_save_vault(uuid,text),public.workflow_simulate(uuid,uuid,text,text),public.citation_save_set(uuid,text,jsonb,jsonb),public.citation_record(uuid,date,text,jsonb),public.report_generate(uuid,uuid,text,date,jsonb),public.workflow_dashboard(uuid),public.workflow_summary(uuid) to authenticated;

-- Receive normalized external sandbox error events only after explicit token provisioning.
create table private.workflow_error_keys(
 agency_id uuid not null,workspace_id uuid primary key,secret_hash text not null check(secret_hash~'^[a-f0-9]{64}$'),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id)
);
alter table private.workflow_error_keys enable row level security;
revoke all on private.workflow_error_keys from public,anon,authenticated;
alter table public.workflow_runs add column external_ref text;
create unique index workflow_external_ref_once on public.workflow_runs(workspace_id,external_ref) where external_ref is not null;
create function public.workflow_receive_error(w uuid,secret text,ref text,f text,n text) returns jsonb language plpgsql security definer set search_path='' as $$
declare cfg private.workflow_error_keys;r public.workflow_runs;err uuid;draft jsonb;begin
 if secret is null or secret !~ '^[a-f0-9]{64}$' then return '{"outcome":"unauthorized"}';end if;
 select * into cfg from private.workflow_error_keys where workspace_id=w;
 if not found or cfg.secret_hash is distinct from encode(sha256(convert_to(secret,'UTF8')),'hex') then return '{"outcome":"unauthorized"}';end if;
 if ref is null or ref !~ '^[A-Za-z0-9_.:-]{1,128}$' or f is null or n is null or not private.workflow_text(to_jsonb(f),80) or not private.workflow_text(to_jsonb(n),80) or f !~ '^[A-Za-z0-9 _.-]+$' or n !~ '^[A-Za-z0-9 _.-]+$' then return '{"outcome":"invalid"}';end if;
 perform pg_advisory_xact_lock(hashtext(w::text));
 select * into cfg from private.workflow_error_keys where workspace_id=w;
 if not found or cfg.secret_hash is distinct from encode(sha256(convert_to(secret,'UTF8')),'hex') then return '{"outcome":"unauthorized"}';end if;
 select * into r from public.workflow_runs where workspace_id=w and external_ref=ref;
 if found then return jsonb_build_object('outcome',case when r.alert_draft->>'workflow'=f and r.node_name=n then 'duplicate' else 'conflict' end);end if;
 insert into public.automation_error_logs(agency_id,workspace_id,workflow_name,node_name,error_message) values(cfg.agency_id,w,f,n,'Normalized sandbox error; raw provider detail excluded') returning id into err;
 draft:=jsonb_build_object('channels',jsonb_build_array('telegram','whatsapp'),'workflow',f,'node',n,'timestampIST',to_char(now() at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI:SS')||' IST','status','draft_only');
 insert into public.workflow_runs(agency_id,workspace_id,request_key,workflow,outcome,node_name,error_id,alert_draft,external_ref) values(cfg.agency_id,w,gen_random_uuid(),'error_monitor','failed',n,err,draft,ref) returning * into r;
 insert into public.security_audit_events(agency_id,workspace_id,event_type,target_id) values(cfg.agency_id,w,'workflow_sandbox_error_received',r.id);
 return '{"outcome":"ok"}';
end;$$;
revoke all on function public.workflow_receive_error(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.workflow_receive_error(uuid,text,text,text,text) to anon,authenticated;
commit;
