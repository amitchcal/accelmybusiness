-- US-1.3: immutable review envelopes, atomic transitions, simulated execution only.
begin;
alter table public.approval_queue add column approval_version integer;
alter table public.approval_queue add column request_key uuid;
alter table public.approval_queue add column simulated_by uuid references auth.users(id);
alter table public.approval_queue add column simulated_at timestamptz;
alter table public.approval_queue add column simulation_receipt text;
alter table public.approval_queue drop constraint approval_queue_status_check;
alter table public.approval_queue add constraint approval_queue_status_check check(status in ('pending','approved','rejected','executed','simulated'));
alter table public.approval_queue add constraint approval_v1_shape check(
 (approval_version is null and request_key is null and simulated_by is null and simulated_at is null and simulation_receipt is null) or
 (approval_version is not distinct from 1 and request_key is not null and status in ('pending','approved','rejected','simulated')
 and ((status='simulated' and simulated_by is not null and simulated_at is not null and simulation_receipt is not null)
 or (status<>'simulated' and simulated_by is null and simulated_at is null and simulation_receipt is null)))
);
create unique index approval_request_keys on public.approval_queue(workspace_id,request_key);
create index approval_review_history on public.approval_queue(workspace_id,status,created_at desc);

alter table private.workspace_access_denials add column attempted_resource_id uuid;
alter table private.workspace_access_denials drop constraint workspace_access_denials_operation_check;
alter table private.workspace_access_denials add constraint workspace_access_denials_operation_check check(operation in
 ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate'));
create or replace function private.record_workspace_denial(w uuid, op text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if (select auth.uid()) is null or w is null or op not in ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate') then raise exception 'invalid audit request'; end if;
 if exists (select 1 from public.workspace_members m where m.workspace_id=w and m.user_id=(select auth.uid())
 and (op in ('read','economics_read') or (op='rename' and m.role in ('owner','admin'))
 or (op='economics_save' and m.role in ('owner','admin','manager'))
 or (op in ('approval_read','approval_submit') and m.role in ('owner','admin','manager','editor'))
 or (op in ('approval_review','approval_simulate') and m.role in ('owner','admin','manager')))) then return; end if;
 insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation) values((select auth.uid()),w,op);
end;
$$;

-- Every reviewed byte is included, not merely an untrusted caller-provided hash.
create function private.approval_hash(action text,p jsonb,preview text) returns text
language sql immutable security invoker set search_path = '' as $$
 select encode(sha256(convert_to(jsonb_build_object('version',1,'actionType',action,'payload',p,'preview',preview)::text,'UTF8')),'hex');
$$;
create function private.approval_preview(action text,p jsonb) returns text
language plpgsql immutable security invoker set search_path = '' as $$
declare k text; n numeric;
begin
 if action is null or action not in ('email_broadcast','whatsapp_broadcast','publish_ad','change_budget','deploy_page') then raise exception 'unsupported action' using errcode='22023'; end if;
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
revoke all on function private.approval_hash(text,jsonb,text),private.approval_preview(text,jsonb) from public,anon,authenticated;

-- Prevent accidental mutation by privileged worker code. Legacy rows are read-only.
create function private.guard_approval_immutable() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
 if tg_op='DELETE' then raise exception 'approval records are immutable'; end if;
 if old.approval_version is distinct from 1 or new.approval_version is distinct from old.approval_version
 or (new.id,new.agency_id,new.workspace_id,new.created_at,new.request_key,new.action_type,new.payload_json,new.diff_preview,new.payload_hash,new.requested_by)
 is distinct from (old.id,old.agency_id,old.workspace_id,old.created_at,old.request_key,old.action_type,old.payload_json,old.diff_preview,old.payload_hash,old.requested_by)
 then raise exception 'approval envelope is immutable'; end if;
 if old.status='pending' and new.status in ('approved','rejected') and new.reviewed_by is not null and new.reviewed_at is not null then return new; end if;
 if old.status='approved' and new.status='simulated' and (new.reviewed_by,new.reviewed_at) is not distinct from (old.reviewed_by,old.reviewed_at)
 and new.simulated_by is not null and new.simulated_at is not null and new.simulation_receipt is not null then return new; end if;
 raise exception 'invalid approval transition';
end;
$$;
revoke all on function private.guard_approval_immutable() from public,anon,authenticated;
create trigger approval_immutable before update or delete on public.approval_queue for each row execute function private.guard_approval_immutable();

-- Central list, scoped by active membership and RLS; pending entries first.
create function public.list_my_approvals(w uuid default null) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare scopes jsonb; result jsonb;
begin
 select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,'role',x.role) order by x.name,x.id),'[]'::jsonb)
 into scopes from public.list_my_workspaces() x where x.role in ('owner','admin','manager','editor') and (w is null or x.id=w);
 if w is not null and jsonb_array_length(scopes)=0 then perform private.record_workspace_denial(w,'approval_read');return null;end if;
 select coalesce(jsonb_agg(to_jsonb(t) order by (t.status='pending') desc,t.created_at desc,t.id desc),'[]'::jsonb) into result
 from (select q.id,q.workspace_id,q.created_at,q.action_type,q.payload_json,q.diff_preview,q.payload_hash,q.status,q.requested_by,q.reviewed_by,q.reviewed_at,q.simulated_by,q.simulated_at,q.simulation_receipt
 from public.approval_queue q where q.approval_version=1 and (w is null or q.workspace_id=w)
 order by (q.status='pending') desc,q.created_at desc,q.id desc limit 200)t;
 return jsonb_build_object('workspaces',scopes,'entries',result);
end;
$$;

-- Stable projection avoids returning internal agency, request key or version fields.
create function private.approval_entry(q public.approval_queue) returns jsonb
language sql immutable security invoker set search_path = '' as $$
 select to_jsonb(q)-'agency_id'-'request_key'-'approval_version';
$$;
revoke all on function private.approval_entry(public.approval_queue) from public,anon,authenticated;

create function public.submit_workspace_approval(w uuid,request_key_arg uuid,required boolean,action text,p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a uuid; actor uuid:=(select auth.uid()); preview text; h text; q public.approval_queue; inserted boolean;
begin
 if actor is null then raise exception 'authentication required' using errcode='42501'; end if;
 select m.agency_id into a from public.workspace_members m where m.workspace_id=w and m.user_id=actor and m.role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'approval_submit');return null;end if;
 if required is distinct from true or request_key_arg is null then raise exception 'approval required' using errcode='22023';end if;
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

-- Same transaction checks role, row, expected hash, recomputed envelope and state.
-- "simulate" only writes a local receipt; no network execution capability exists.
create function public.decide_workspace_approval(w uuid,approval_id uuid,operation text,expected_hash text) returns jsonb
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
revoke all on function public.list_my_approvals(uuid),public.submit_workspace_approval(uuid,uuid,boolean,text,jsonb),public.decide_workspace_approval(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.list_my_approvals(uuid),public.submit_workspace_approval(uuid,uuid,boolean,text,jsonb),public.decide_workspace_approval(uuid,uuid,text,text) to authenticated;
commit;
