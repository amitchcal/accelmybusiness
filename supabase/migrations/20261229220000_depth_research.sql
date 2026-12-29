begin;
alter table private.workspace_access_denials drop constraint workspace_access_denials_operation_check;
alter table private.workspace_access_denials add constraint workspace_access_denials_operation_check check(operation in
 ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run'));
create or replace function private.record_workspace_denial(w uuid, op text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if (select auth.uid()) is null or w is null or op not in ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run') then raise exception 'invalid audit request';end if;
 if exists (select 1 from public.workspace_members m where m.workspace_id=w and m.user_id=(select auth.uid())
 and (op in ('read','economics_read') or (op='rename' and m.role in ('owner','admin'))
 or (op='economics_save' and m.role in ('owner','admin','manager'))
 or (op in ('approval_read','approval_submit','brain_read','brain_submit','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run') and m.role in ('owner','admin','manager','editor'))
 or (op in ('approval_review','approval_simulate') and m.role in ('owner','admin','manager'))
 or (op='brain_review' and m.role='owner'))) then return;end if;
 insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation) values((select auth.uid()),w,op);
end;$$;


-- Access authorization only. No raw evidence, report, claims, URLs or review notes persisted.
create function public.research_workspace_access(w uuid,operation text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare r jsonb;
begin
 if operation not in ('research_read','research_run') or operation is null then raise exception 'invalid research operation';end if;
 if (select auth.uid()) is null then raise exception 'authentication required' using errcode='42501';end if;
 select jsonb_build_object('workspaceName',x.name,'role',x.role) into r from public.list_my_workspaces() x where x.id=w and x.role in ('owner','admin','manager','editor');
 if r is null then perform private.record_workspace_denial(w,operation);end if;
 return r;
end;$$;
revoke all on function public.research_workspace_access(uuid,text) from public,anon,authenticated;
grant execute on function public.research_workspace_access(uuid,text) to authenticated;
commit;
