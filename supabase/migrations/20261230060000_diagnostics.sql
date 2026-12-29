begin;
alter table private.workspace_access_denials drop constraint workspace_access_denials_operation_check;
alter table private.workspace_access_denials add constraint workspace_access_denials_operation_check check(operation in
 ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run','stack_review','landing_review','micro_review','compliance_review'));
create or replace function private.record_workspace_denial(w uuid, op text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if (select auth.uid()) is null or w is null or op not in ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run','stack_review','landing_review','micro_review','compliance_review') then raise exception 'invalid audit request';end if;
 if exists (select 1 from public.workspace_members m where m.workspace_id=w and m.user_id=(select auth.uid())
 and (op in ('read','economics_read') or (op='rename' and m.role in ('owner','admin'))
 or (op='economics_save' and m.role in ('owner','admin','manager'))
 or (op in ('approval_read','approval_submit','brain_read','brain_submit','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run') and m.role in ('owner','admin','manager','editor'))
 or (op in ('approval_review','approval_simulate','stack_review','landing_review','micro_review','compliance_review') and m.role in ('owner','admin','manager'))
 or (op='brain_review' and m.role='owner'))) then return;end if;
 insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation) values((select auth.uid()),w,op);
end;$$;






-- Source access only; imported metrics and reports remain request-local.
create function public.list_diagnostics_context(w uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r jsonb;
begin
 select jsonb_build_object('workspaceName',x.name,'role',x.role,'economics',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'name',e.input_json->>'campaignName','mac',e.result_json->'mac','maxLeadCost',e.result_json->'maxLeadCost') order by e.created_at desc,e.id) from (select * from public.unit_economics where workspace_id=w and agency_id=x.agency_id and result_json is not null order by created_at desc,id limit 100)e),'[]'::jsonb)) into r from public.list_my_workspaces() x where x.id=w and x.role in ('owner','admin','manager','editor');
 if r is null then perform private.record_workspace_denial(w,'diagnostics_read');end if;return r;
end;$$;
create function public.get_diagnostics_economics(w uuid,sheet_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());e public.unit_economics;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'diagnostics_run');return null;end if;
 select * into e from public.unit_economics where id=sheet_id and workspace_id=w and agency_id=a and result_json is not null;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'diagnostics_run',sheet_id);return null;end if;
 if e.result_json is distinct from private.calculate_economics_v1(e.input_json) then raise exception 'economics source mismatch';end if;
 return jsonb_build_object('sheet',jsonb_build_object('id',e.id,'created_at',e.created_at,'input_json',e.input_json,'result_json',e.result_json),'economicsHash',private.stack_hash(jsonb_build_object('input',e.input_json,'result',e.result_json)));
end;$$;
revoke all on function public.list_diagnostics_context(uuid),public.get_diagnostics_economics(uuid,uuid) from public,anon,authenticated;
grant execute on function public.list_diagnostics_context(uuid),public.get_diagnostics_economics(uuid,uuid) to authenticated;
commit;
