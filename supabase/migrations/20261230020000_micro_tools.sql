begin;
alter table private.workspace_access_denials drop constraint workspace_access_denials_operation_check;
alter table private.workspace_access_denials add constraint workspace_access_denials_operation_check check(operation in
 ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','stack_review','landing_review','micro_review'));
create or replace function private.record_workspace_denial(w uuid, op text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if (select auth.uid()) is null or w is null or op not in ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','stack_review','landing_review','micro_review') then raise exception 'invalid audit request';end if;
 if exists (select 1 from public.workspace_members m where m.workspace_id=w and m.user_id=(select auth.uid())
 and (op in ('read','economics_read') or (op='rename' and m.role in ('owner','admin'))
 or (op='economics_save' and m.role in ('owner','admin','manager'))
 or (op in ('approval_read','approval_submit','brain_read','brain_submit','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export') and m.role in ('owner','admin','manager','editor'))
 or (op in ('approval_review','approval_simulate','stack_review','landing_review','micro_review') and m.role in ('owner','admin','manager'))
 or (op='brain_review' and m.role='owner'))) then return;end if;
 insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation) values((select auth.uid()),w,op);
end;$$;


create table public.micro_tool_versions(
 id uuid primary key default gen_random_uuid(),agency_id uuid not null,workspace_id uuid not null,
 created_at timestamptz not null default now(),created_by uuid not null references auth.users(id),
 rule_version integer not null default 1 check(rule_version=1),logic_json jsonb not null,test_cases_json jsonb not null,
 payload_hash text not null check(payload_hash ~ '^[a-f0-9]{64}$'),
 status text not null default 'pending_review' check(status in ('pending_review','verified','rejected')),
 reviewed_at timestamptz,reviewed_by uuid references auth.users(id),manual_results bigint[],
 unique(agency_id,workspace_id,id),foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 check((status='pending_review' and reviewed_at is null and reviewed_by is null and manual_results is null)
 or (status='verified' and reviewed_at is not null and reviewed_by is not null and manual_results is not null and cardinality(manual_results)=3)
 or (status='rejected' and reviewed_at is not null and reviewed_by is not null and manual_results is null))
);
alter table public.micro_tool_versions enable row level security;
revoke all on public.micro_tool_versions from public,anon,authenticated;
grant select on public.micro_tool_versions to authenticated;
create policy micro_read on public.micro_tool_versions for select to authenticated using(private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));
create index micro_workspace_idx on public.micro_tool_versions(workspace_id,created_at desc);
create function private.guard_micro_version() returns trigger language plpgsql set search_path='' as $$
begin
 if TG_OP='DELETE' then raise exception 'immutable micro-tool';end if;
 if (to_jsonb(new)-'status'-'reviewed_at'-'reviewed_by'-'manual_results') is distinct from (to_jsonb(old)-'status'-'reviewed_at'-'reviewed_by'-'manual_results') or old.status<>'pending_review' or new.status not in ('verified','rejected') then raise exception 'immutable micro-tool';end if;
 return new;
end;$$;
create trigger micro_immutable before update or delete on public.micro_tool_versions for each row execute function private.guard_micro_version();
create function private.micro_validate(x jsonb) returns void language plpgsql immutable set search_path='' as $$
declare k text;lo bigint;hi bigint;maximum bigint;
begin
 if jsonb_typeof(x) is distinct from 'object' then raise exception 'invalid logic';end if;
 if (select count(*) from jsonb_object_keys(x))<>4 or not(x ?& array['title','kind','low','high']) then raise exception 'unexpected logic fields';end if;
 perform private.stack_text(x->'title',100);
 if x->>'title' is distinct from btrim(x->>'title') or x->>'title' ~ '[[:cntrl:]]' then raise exception 'invalid title';end if;
 if jsonb_typeof(x->'kind') is distinct from 'string' or x->>'kind' not in ('emi','roi','fee','package','quiz') then raise exception 'unsupported rule';end if;
 k=x->>'kind';maximum=case when k='package' then 5000000000 when k='quiz' then 12 else 0 end;
 lo=private.stack_integer(x->'low',case when maximum=0 then 0 else 1 end,maximum);
 hi=private.stack_integer(x->'high',case when maximum=0 then 0 else 1 end,maximum);
 if maximum>0 and hi<=lo then raise exception 'thresholds must increase';end if;
end;$$;
-- Exact integer rational rounding, ties away from zero; positive denominator.
create function private.micro_round(n numeric,d numeric) returns bigint language sql immutable set search_path='' as $$
 select (case when n<0 then -1 else 1 end*div(2*abs(n)+d,2*d))::bigint
$$;
-- Private deterministic case evaluator only; visitor inputs are local and never sent to DB.
create function private.micro_compute(l jsonb,x jsonb) returns bigint language plpgsql immutable set search_path='' as $$
declare k text:=l->>'kind';p numeric;rate numeric;n integer;a numeric:=1;z numeric:=1;score bigint;i integer;
begin
 if k='emi' then
   p=(x->>'principal')::numeric;rate=(x->>'annualRate')::numeric;n=(x->>'months')::integer;
   if rate=0 then return private.micro_round(p,n);end if;
   for i in 1..n loop a=a*(120000+rate);z=z*120000;end loop;
   return private.micro_round(p*rate*a,120000*(a-z));
 elsif k='roi' then return private.micro_round(((x->>'revenue')::numeric-(x->>'cost')::numeric)*10000,(x->>'cost')::numeric);
 elsif k='fee' then return private.micro_round((x->>'amount')::numeric*(x->>'rate')::numeric+(x->>'fixed')::numeric*10000,10000);
 elsif k='package' then score=(x->>'budget')::bigint;
 elsif k='quiz' then score=(x->>'need')::bigint+(x->>'readiness')::bigint+(x->>'scope')::bigint;
 else raise exception 'unsupported rule';end if;
 return case when score<(l->>'low')::bigint then 1 when score<(l->>'high')::bigint then 2 else 3 end;
end;$$;
create function private.micro_quiz_inputs(n integer) returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_object('need',least(n,4),'readiness',least(greatest(n-4,0),4),'scope',greatest(n-8,0))
$$;
create function private.micro_cases(x jsonb) returns jsonb language plpgsql immutable set search_path='' as $$
declare k text:=x->>'kind';a jsonb;lo bigint;hi bigint;
begin
 perform private.micro_validate(x);
 lo=(x->>'low')::bigint;hi=(x->>'high')::bigint;
 a=case k
 when 'emi' then '[{"principal":120000,"annualRate":0,"months":12},{"principal":10000000,"annualRate":1200,"months":12},{"principal":100000,"annualRate":1200,"months":1}]'::jsonb
 when 'roi' then '[{"cost":100000,"revenue":100000},{"cost":100000,"revenue":150000},{"cost":100000,"revenue":50000}]'::jsonb
 when 'fee' then '[{"amount":0,"rate":500,"fixed":0},{"amount":100000,"rate":250,"fixed":1000},{"amount":1,"rate":5000,"fixed":0}]'::jsonb
 when 'package' then jsonb_build_array(jsonb_build_object('budget',lo-1),jsonb_build_object('budget',lo),jsonb_build_object('budget',hi))
 when 'quiz' then jsonb_build_array(private.micro_quiz_inputs((lo-1)::integer),private.micro_quiz_inputs(lo::integer),private.micro_quiz_inputs(hi::integer)) end;
 return (select jsonb_agg(jsonb_build_object('id','case-'||i::text,'inputs',v,'expected',private.micro_compute(x,v)) order by i) from jsonb_array_elements(a) with ordinality q(v,i));
end;$$;
create function private.micro_hash(x jsonb,c jsonb) returns text language sql immutable set search_path='' as $$select private.stack_hash(jsonb_build_object('rule_version',1,'logic',x,'cases',c))$$;
create function private.micro_json(r public.micro_tool_versions) returns jsonb language sql stable set search_path='' as $$select to_jsonb(r)-'agency_id'-'workspace_id'$$;
create function private.micro_expected(c jsonb) returns bigint[] language sql immutable set search_path='' as $$select array_agg((v->>'expected')::bigint order by i) from jsonb_array_elements(c) with ordinality q(v,i)$$;
revoke all on function private.guard_micro_version(),private.micro_validate(jsonb),private.micro_round(numeric,numeric),private.micro_compute(jsonb,jsonb),private.micro_quiz_inputs(integer),private.micro_cases(jsonb),private.micro_hash(jsonb,jsonb),private.micro_json(public.micro_tool_versions),private.micro_expected(jsonb) from public,anon,authenticated;
grant execute on function private.micro_json(public.micro_tool_versions) to authenticated;

create function public.list_micro_tools(w uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r jsonb;
begin
 select jsonb_build_object('workspaceName',x.name,'role',x.role,'tools',coalesce((select jsonb_agg(private.micro_json(t) order by t.created_at desc,t.id) from (select q.* from public.micro_tool_versions q where q.workspace_id=w and q.agency_id=x.agency_id order by q.created_at desc,q.id limit 30)t),'[]'::jsonb)) into r from public.list_my_workspaces() x where x.id=w and x.role in ('owner','admin','manager','editor');
 if r is null then perform private.record_workspace_denial(w,'micro_read');end if;return r;
end;$$;
create function public.create_micro_tool(w uuid,x jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r public.micro_tool_versions;c jsonb;
begin
 if actor is null then raise exception 'authentication required';end if;
 select m.agency_id into a from public.workspace_members m where m.workspace_id=w and m.user_id=actor and m.role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'micro_create');return null;end if;
 c=private.micro_cases(x);
 insert into public.micro_tool_versions(agency_id,workspace_id,created_by,logic_json,test_cases_json,payload_hash) values(a,w,actor,x,c,private.micro_hash(x,c)) returning * into r;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'micro_created',r.id,jsonb_build_object('payload_hash',r.payload_hash,'case_count',3,'launch_allowed',false));
 return jsonb_build_object('outcome','ok','tool',private.micro_json(r));
end;$$;
create function public.review_micro_tool(w uuid,tool_id uuid,expected_hash text,decision text,manual_results bigint[],acknowledged boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r public.micro_tool_versions;
begin
 if actor is null then raise exception 'authentication required';end if;
 select m.agency_id into a from public.workspace_members m where m.workspace_id=w and m.user_id=actor and m.role in ('owner','admin','manager') for share;
 if not found then perform private.record_workspace_denial(w,'micro_review');return null;end if;
 select * into r from public.micro_tool_versions where id=tool_id and agency_id=a and workspace_id=w for update;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'micro_review',tool_id);return null;end if;
 if r.status<>'pending_review' or r.rule_version<>1 or r.payload_hash is distinct from expected_hash or r.payload_hash is distinct from private.micro_hash(r.logic_json,r.test_cases_json) or r.test_cases_json is distinct from private.micro_cases(r.logic_json) then return jsonb_build_object('outcome','conflict');end if;
 if acknowledged is distinct from true then raise exception 'hand-verification acknowledgment required';end if;
 if decision='verify' then
   if manual_results is distinct from private.micro_expected(r.test_cases_json) then return jsonb_build_object('outcome','mismatch');end if;
 elsif decision='reject' then
   if manual_results is not null then raise exception 'invalid rejection';end if;
 else raise exception 'invalid decision';end if;
 update public.micro_tool_versions set status=case when decision='verify' then 'verified' else 'rejected' end,reviewed_at=now(),reviewed_by=actor,manual_results=review_micro_tool.manual_results where id=r.id returning * into r;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'micro_'||r.status,r.id,jsonb_build_object('payload_hash',r.payload_hash,'hand_verification_only',true,'launch_allowed',false));
 return jsonb_build_object('outcome','ok','tool',private.micro_json(r));
end;$$;
create function public.export_micro_tool(w uuid,tool_id uuid,expected_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r public.micro_tool_versions;
begin
 if actor is null then raise exception 'authentication required';end if;
 select m.agency_id into a from public.workspace_members m where m.workspace_id=w and m.user_id=actor and m.role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'micro_export');return null;end if;
 select * into r from public.micro_tool_versions where id=tool_id and agency_id=a and workspace_id=w for share;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'micro_export',tool_id);return null;end if;
 if r.status<>'verified' or r.rule_version<>1 or r.payload_hash is distinct from expected_hash or r.payload_hash is distinct from private.micro_hash(r.logic_json,r.test_cases_json) or r.test_cases_json is distinct from private.micro_cases(r.logic_json) or r.manual_results is distinct from private.micro_expected(r.test_cases_json) then return jsonb_build_object('outcome','conflict');end if;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'micro_export_authorized',r.id,jsonb_build_object('payload_hash',r.payload_hash,'launch_allowed',false));
 return jsonb_build_object('outcome','ok','tool',private.micro_json(r));
end;$$;
revoke all on function public.list_micro_tools(uuid),public.create_micro_tool(uuid,jsonb),public.review_micro_tool(uuid,uuid,text,text,bigint[],boolean),public.export_micro_tool(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.list_micro_tools(uuid),public.create_micro_tool(uuid,jsonb),public.review_micro_tool(uuid,uuid,text,text,bigint[],boolean),public.export_micro_tool(uuid,uuid,text) to authenticated;
commit;
