begin;
alter table public.skills_prompts add column trigger_description text;
alter table public.skills_prompts add column house_rules text;
alter table public.skills_prompts add column schema_version integer;
alter table public.skills_prompts add column revision integer;
alter table public.skills_prompts add column created_by uuid references auth.users(id);
alter table public.skills_prompts add column updated_by uuid references auth.users(id);
alter table public.skills_prompts add column updated_at timestamptz;
alter table public.skills_prompts add constraint skill_v1_shape check(
 (schema_version is null and revision is null) or
 (schema_version is not distinct from 1 and revision is not null and revision>0 and trigger_description is not null and house_rules is not null and created_by is not null and updated_by is not null and updated_at is not null and jsonb_typeof(variables_json)='array')
);
revoke insert(agency_id,workspace_id,name,character,context_template,command,criteria,check_rules,category,model_tier,variables_json), update(name,character,context_template,command,criteria,check_rules,category,model_tier,variables_json) on public.skills_prompts from authenticated;
drop policy skills_prompts_insert on public.skills_prompts;
drop policy skills_prompts_update on public.skills_prompts;
create index skill_vault_workspace on public.skills_prompts(workspace_id,category,updated_at desc);

alter table private.workspace_access_denials drop constraint workspace_access_denials_operation_check;
alter table private.workspace_access_denials add constraint workspace_access_denials_operation_check check(operation in
 ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run'));
create or replace function private.record_workspace_denial(w uuid, op text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if (select auth.uid()) is null or w is null or op not in ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run') then raise exception 'invalid audit request';end if;
 if exists (select 1 from public.workspace_members m where m.workspace_id=w and m.user_id=(select auth.uid())
 and (op in ('read','economics_read') or (op='rename' and m.role in ('owner','admin'))
 or (op='economics_save' and m.role in ('owner','admin','manager'))
 or (op in ('approval_read','approval_submit','brain_read','brain_submit','brain_search','brain_stress','skill_read','skill_save','skill_run') and m.role in ('owner','admin','manager','editor'))
 or (op in ('approval_review','approval_simulate') and m.role in ('owner','admin','manager'))
 or (op='brain_review' and m.role='owner'))) then return;end if;
 insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation) values((select auth.uid()),w,op);
end;$$;

create function private.skill_template(x jsonb) returns jsonb language plpgsql immutable security invoker set search_path='' as $$
declare k text; value text; vars jsonb;
begin
 if jsonb_typeof(x) is distinct from 'object' then raise exception 'invalid template' using errcode='22023';end if;
 if (select count(*) from jsonb_object_keys(x))<>10 or not(x ?& array['name','trigger_description','category','model_tier','house_rules','character','context_template','command','criteria','check_rules']) then raise exception 'invalid fields' using errcode='22023';end if;
 foreach k in array array['name','trigger_description','category','model_tier','house_rules','character','context_template','command','criteria','check_rules'] loop
   if jsonb_typeof(x->k) is distinct from 'string' then raise exception 'invalid field' using errcode='22023';end if;
   value=x->>k;
   if value !~ '[^[:space:]]' or char_length(value)>(case when k='name' then 100 when k='trigger_description' then 500 else 3000 end) then raise exception 'invalid field length' using errcode='22023';end if;
   x=jsonb_set(x,array[k],to_jsonb(btrim(value)));
 end loop;
 if x->>'category' not in ('content','ads','sales','research','ops') or x->>'model_tier' not in ('TIER_1_FRONTIER','TIER_2_WORKHORSE','TIER_3_FAST') or strpos(x->>'check_rules','[VERIFY]')=0 then raise exception 'invalid category, tier or Check layer' using errcode='22023';end if;
 select coalesce(jsonb_agg(v order by v collate "C"),'[]'::jsonb) into vars from
 (select distinct m[1] as v from unnest(array[x->>'character',x->>'context_template',x->>'command',x->>'criteria',x->>'check_rules',x->>'house_rules']) t(s) cross join lateral regexp_matches(t.s,'\[([a-z][a-z0-9_]{0,31})\]','g') m) z;
 if jsonb_array_length(vars)>20 then raise exception 'too many variables' using errcode='22023';end if;
 return x||jsonb_build_object('variables_json',vars);
end;$$;
create function private.skill_json(r public.skills_prompts) returns jsonb language sql stable security invoker set search_path='' as $$
 select to_jsonb(r)-'agency_id'-'workspace_id'-'schema_version'-'created_by'-'updated_by';
$$;
revoke all on function private.skill_template(jsonb),private.skill_json(public.skills_prompts) from public,anon,authenticated;
grant execute on function private.skill_json(public.skills_prompts) to authenticated;
create function public.list_workspace_skills(w uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r jsonb;
begin
 select jsonb_build_object('workspaceName',x.name,'role',x.role,'skills',coalesce((select jsonb_agg(private.skill_json(s) order by s.category,s.name,s.id)
 from (select q.* from public.skills_prompts q where q.workspace_id=w and q.agency_id=x.agency_id and q.schema_version=1 order by q.updated_at desc,q.id limit 100)s),'[]'::jsonb))
 into r from public.list_my_workspaces() x where x.id=w and x.role in ('owner','admin','manager','editor');
 if r is null then perform private.record_workspace_denial(w,'skill_read');end if;return r;
end;$$;

create function public.save_workspace_skill(w uuid,skill_id uuid,expected_revision integer,x jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r public.skills_prompts;event text;
begin
 if actor is null then raise exception 'authentication required' using errcode='42501';end if;
 select m.agency_id into a from public.workspace_members m where m.workspace_id=w and m.user_id=actor and m.role in ('owner','admin','manager','editor') for share;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'skill_save',skill_id);return null;end if;
 x=private.skill_template(x);
 if skill_id is null then
   if expected_revision is not null then raise exception 'unexpected revision' using errcode='22023';end if;
   insert into public.skills_prompts(agency_id,workspace_id,schema_version,revision,created_by,updated_by,updated_at,name,trigger_description,category,model_tier,house_rules,character,context_template,command,criteria,check_rules,variables_json)
   values(a,w,1,1,actor,actor,now(),x->>'name',x->>'trigger_description',x->>'category',x->>'model_tier',x->>'house_rules',x->>'character',x->>'context_template',x->>'command',x->>'criteria',x->>'check_rules',x->'variables_json') returning * into r;event='skill_created';
 else
   select * into r from public.skills_prompts where id=skill_id and workspace_id=w and agency_id=a and schema_version=1 for update;
   if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'skill_save',skill_id);return null;end if;
   if r.revision is distinct from expected_revision then return jsonb_build_object('outcome','conflict');end if;
   update public.skills_prompts set revision=r.revision+1,updated_by=actor,updated_at=now(),name=x->>'name',trigger_description=x->>'trigger_description',category=x->>'category',model_tier=x->>'model_tier',house_rules=x->>'house_rules',character=x->>'character',context_template=x->>'context_template',command=x->>'command',criteria=x->>'criteria',check_rules=x->>'check_rules',variables_json=x->'variables_json'
   where id=r.id returning * into r;event='skill_updated';
 end if;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,event,r.id,jsonb_build_object('revision',r.revision));
 return jsonb_build_object('outcome','ok','skill',private.skill_json(r));
end;$$;

-- Verify and lock membership. Only the matching skill and one signed-off Brain release are returned.
-- This records context preparation, NOT external inference. No provider call or raw variable storage.
create function public.prepare_workspace_skill(w uuid,skill_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r public.skills_prompts;b public.brain_releases; sources jsonb;
begin
 if actor is null then raise exception 'authentication required' using errcode='42501';end if;
 select m.agency_id into a from public.workspace_members m where m.workspace_id=w and m.user_id=actor and m.role in ('owner','admin','manager','editor') for share;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'skill_run',skill_id);return null;end if;
 select * into r from public.skills_prompts where id=skill_id and workspace_id=w and agency_id=a and schema_version=1 for share;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'skill_run',skill_id);return null;end if;
 -- Serialize against the owner publication operation: same workspace lock order as Brain review.
 perform 1 from public.workspaces where id=w and agency_id=a for share;
 select * into b from public.brain_releases where workspace_id=w and agency_id=a and status='active';
 if not found then return jsonb_build_object('outcome','no_active_brain');end if;
 select coalesce(jsonb_agg(jsonb_build_object('organ',d.organ,'docId',d.id) order by d.organ),'[]'::jsonb) into sources
 from public.business_brain_docs d where d.workspace_id=w and d.agency_id=a and d.release_id=b.id and d.is_active;
 if jsonb_array_length(sources)<>4 then raise exception 'incomplete active Brain';end if;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata)
 values(a,w,actor,'skill_context_prepared',r.id,jsonb_build_object('revision',r.revision,'brain_version',b.version,'brain_hash',b.content_hash,'mode','local_preview'));
 return jsonb_build_object('outcome','ok','prepared',jsonb_build_object('skill',private.skill_json(r),'brain',jsonb_build_object('version',b.version,'releaseId',b.id,'contentHash',b.content_hash,'answers',b.answers,'sources',sources)));
end;$$;
revoke all on function public.list_workspace_skills(uuid),public.save_workspace_skill(uuid,uuid,integer,jsonb),public.prepare_workspace_skill(uuid,uuid) from public,anon,authenticated;
grant execute on function public.list_workspace_skills(uuid),public.save_workspace_skill(uuid,uuid,integer,jsonb),public.prepare_workspace_skill(uuid,uuid) to authenticated;
commit;
