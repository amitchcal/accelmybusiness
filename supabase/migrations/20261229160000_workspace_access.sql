-- US-1.1: scoped workspace endpoints and append-only denied-attempt audit.
begin;
create table private.workspace_access_denials (
 id bigint generated always as identity primary key,
 actor_id uuid not null,
 attempted_workspace_id uuid not null,
 operation text not null check(operation in ('read','rename')),
 created_at timestamptz not null default now()
);
alter table private.workspace_access_denials enable row level security;
revoke all on private.workspace_access_denials from public,anon,authenticated;
-- Deliberately no workspace FK: nonexistent and inaccessible IDs behave identically.
-- The actor is taken only from the verified session. Never store payloads or secrets.
create function private.record_workspace_denial(w uuid, op text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if (select auth.uid()) is null or w is null or op not in ('read','rename') then
   raise exception 'invalid audit request';
 end if;
 if exists (select 1 from public.workspace_members m
   where m.workspace_id=w and m.user_id=(select auth.uid())
   and (op='read' or m.role in ('owner','admin'))) then
   return;
 end if;
 insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation)
 values ((select auth.uid()),w,op);
end;
$$;
revoke all on function private.record_workspace_denial(uuid,text) from public,anon,authenticated;
grant execute on function private.record_workspace_denial(uuid,text) to authenticated;
-- Only the name column may be changed, only by owners/admins of this workspace.
grant update(name) on public.workspaces to authenticated;
create policy workspace_rename on public.workspaces for update to authenticated
 using (private.workspace_role_for(agency_id,id) in ('owner','admin'))
 with check (private.workspace_role_for(agency_id,id) in ('owner','admin'));

create function public.list_my_workspaces()
returns table(id uuid, agency_id uuid, name text, role public.workspace_role)
language sql stable security invoker set search_path = '' as $$
 select w.id,w.agency_id,w.name,m.role from public.workspaces w
 join public.workspace_members m on m.workspace_id=w.id and m.agency_id=w.agency_id
 where m.user_id=(select auth.uid()) order by w.name,w.id;
$$;
create function public.read_my_workspace(w uuid)
returns table(id uuid, agency_id uuid, name text, role public.workspace_role)
language plpgsql security invoker set search_path = '' as $$
begin
 return query select x.id,x.agency_id,x.name,x.role from public.list_my_workspaces() x where x.id=w;
 if not found then perform private.record_workspace_denial(w,'read'); end if;
end;
$$;
create function public.rename_my_workspace(w uuid, new_name text)
returns table(id uuid, agency_id uuid, name text, role public.workspace_role)
language plpgsql security invoker set search_path = '' as $$
begin
 if new_name is null or length(trim(new_name)) not between 1 and 100 then
   raise exception 'invalid workspace name' using errcode='22023';
 end if;
 update public.workspaces as s set name=trim(new_name) where s.id=w;
 if not found then
   perform private.record_workspace_denial(w,'rename');
   return;
 end if;
 return query select x.id,x.agency_id,x.name,x.role from public.list_my_workspaces() x where x.id=w;
end;
$$;
revoke all on function public.list_my_workspaces(),public.read_my_workspace(uuid),public.rename_my_workspace(uuid,text) from public,anon,authenticated;
grant execute on function public.list_my_workspaces(),public.read_my_workspace(uuid),public.rename_my_workspace(uuid,text) to authenticated;
commit;
