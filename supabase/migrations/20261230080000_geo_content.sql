begin;
alter table private.workspace_access_denials drop constraint workspace_access_denials_operation_check;
alter table private.workspace_access_denials add constraint workspace_access_denials_operation_check check(operation in
 ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run','seo_read','seo_review','geo_read','geo_review','stack_review','landing_review','micro_review','compliance_review'));
create or replace function private.record_workspace_denial(w uuid, op text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if (select auth.uid()) is null or w is null or op not in ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run','seo_read','seo_review','geo_read','geo_review','stack_review','landing_review','micro_review','compliance_review') then raise exception 'invalid audit request';end if;
 if exists (select 1 from public.workspace_members m where m.workspace_id=w and m.user_id=(select auth.uid())
 and (op in ('read','economics_read') or (op='rename' and m.role in ('owner','admin'))
 or (op='economics_save' and m.role in ('owner','admin','manager'))
 or (op in ('approval_read','approval_submit','brain_read','brain_submit','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run','seo_read','geo_read') and m.role in ('owner','admin','manager','editor'))
 or (op in ('approval_review','approval_simulate','stack_review','landing_review','micro_review','compliance_review','seo_review','geo_review') and m.role in ('owner','admin','manager'))
 or (op='brain_review' and m.role='owner'))) then return;end if;
 insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation) values((select auth.uid()),w,op);
end;$$;







-- Authorization only. Content evidence and draft reports are not retained in database.
create function public.geo_workspace_access(w uuid,review boolean) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare r jsonb;
begin
 if review is null then raise exception 'review flag required';end if;
 select jsonb_build_object('workspaceName',x.name,'role',x.role) into r
 from public.list_my_workspaces() x where x.id=w and
 (case when review then x.role in ('owner','admin','manager') else x.role in ('owner','admin','manager','editor') end);
 if r is null then perform private.record_workspace_denial(w,case when review then 'geo_review' else 'geo_read' end);end if;
 return r;
end;$$;
revoke all on function public.geo_workspace_access(uuid,boolean) from public,anon,authenticated;
grant execute on function public.geo_workspace_access(uuid,boolean) to authenticated;
commit;
