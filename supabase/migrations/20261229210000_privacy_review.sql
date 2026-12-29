-- US-2.3: metadata-only review receipts. No raw or masked document storage.
begin;
create table private.privacy_signing_key (
 singleton boolean primary key default true check(singleton), secret bytea not null check(octet_length(secret)=32)
);
alter table private.privacy_signing_key enable row level security;
revoke all on private.privacy_signing_key from public,anon,authenticated;
-- Provision a random 32-byte secret in a trusted authorized sandbox and matching server env.
-- No default key, no migration-embedded credential.
create table public.privacy_previews(
 id uuid primary key, agency_id uuid not null,workspace_id uuid not null, actor_id uuid not null references auth.users(id),
 source_kind text not null check(source_kind in ('csv','whatsapp','transcript','text','skill_prompt')),
 masked_hash text not null check(masked_hash ~ '^[a-f0-9]{64}$'),
 redaction_count integer not null check(redaction_count between 0 and 262144),
 status text not null default 'pending_review' check(status in ('pending_review','reviewed','rejected','simulated')),
 created_at timestamptz not null default now(),expires_at timestamptz not null default now()+interval '30 minutes',
 reviewed_at timestamptz,simulated_at timestamptz,
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 check((status='pending_review' and reviewed_at is null and simulated_at is null) or
 (status in ('reviewed','rejected') and reviewed_at is not null and simulated_at is null) or
 (status='simulated' and reviewed_at is not null and simulated_at is not null))
);
alter table public.privacy_previews enable row level security;
revoke all on public.privacy_previews from public,anon,authenticated;
grant select on public.privacy_previews to authenticated;
create policy privacy_receipt_read on public.privacy_previews for select to authenticated
 using(actor_id=(select auth.uid()) and private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));
create index privacy_receipt_history on public.privacy_previews(workspace_id,actor_id,created_at desc);

alter table private.workspace_access_denials drop constraint workspace_access_denials_operation_check;
alter table private.workspace_access_denials add constraint workspace_access_denials_operation_check check(operation in
 ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review'));
create or replace function private.record_workspace_denial(w uuid, op text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if (select auth.uid()) is null or w is null or op not in ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review') then raise exception 'invalid audit request';end if;
 if exists (select 1 from public.workspace_members m where m.workspace_id=w and m.user_id=(select auth.uid())
 and (op in ('read','economics_read') or (op='rename' and m.role in ('owner','admin'))
 or (op='economics_save' and m.role in ('owner','admin','manager'))
 or (op in ('approval_read','approval_submit','brain_read','brain_submit','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review') and m.role in ('owner','admin','manager','editor'))
 or (op in ('approval_review','approval_simulate') and m.role in ('owner','admin','manager'))
 or (op='brain_review' and m.role='owner'))) then return;end if;
 insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation) values((select auth.uid()),w,op);
end;$$;

-- RFC 2104 HMAC-SHA256 with fixed 32-byte key using PostgreSQL built-in SHA256.
-- The private key is not available to ordinary users. No public signer endpoint.
create function private.privacy_valid_signature(message text,signature text) returns boolean
language plpgsql security definer set search_path='' as $$
declare k bytea; inner_pad bytea:=decode(repeat('36',64),'hex'); outer_pad bytea:=decode(repeat('5c',64),'hex'); i integer; expected bytea; supplied bytea; difference integer:=0;
begin
 if signature is null or signature !~ '^[a-f0-9]{64}$' then return false;end if;
 select secret into k from private.privacy_signing_key where singleton;
 if not found then return false;end if;
 for i in 0..31 loop
   inner_pad=set_byte(inner_pad,i,get_byte(inner_pad,i)#get_byte(k,i));
   outer_pad=set_byte(outer_pad,i,get_byte(outer_pad,i)#get_byte(k,i));
 end loop;
 expected=sha256(outer_pad||sha256(inner_pad||convert_to(message,'UTF8'))); supplied=decode(signature,'hex');
 for i in 0..31 loop difference=difference|(get_byte(expected,i)#get_byte(supplied,i));end loop;
 return difference=0;
end;$$;
revoke all on function private.privacy_valid_signature(text,text) from public,anon,authenticated;
create function private.privacy_receipt(r public.privacy_previews) returns jsonb
language sql stable security invoker set search_path='' as $$select to_jsonb(r)-'agency_id'-'workspace_id'-'actor_id';$$;
revoke all on function private.privacy_receipt(public.privacy_previews) from public,anon,authenticated;
grant execute on function private.privacy_receipt(public.privacy_previews) to authenticated;

create function private.guard_privacy_receipt() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='DELETE' then raise exception 'privacy receipt immutable';end if;
 if (new.id,new.agency_id,new.workspace_id,new.actor_id,new.source_kind,new.masked_hash,new.redaction_count,new.created_at,new.expires_at) is distinct from(old.id,old.agency_id,old.workspace_id,old.actor_id,old.source_kind,old.masked_hash,old.redaction_count,old.created_at,old.expires_at) then raise exception 'privacy receipt immutable';end if;
 if old.status='pending_review' and new.status in ('reviewed','rejected') then return new;end if;
 if old.status='reviewed' and new.status='simulated' and new.reviewed_at is not distinct from old.reviewed_at then return new;end if;
 raise exception 'invalid privacy transition';
end;$$;
create trigger privacy_receipt_guard before update or delete on public.privacy_previews for each row execute function private.guard_privacy_receipt();
revoke all on function private.guard_privacy_receipt() from public,anon,authenticated;

create function public.list_workspace_privacy(w uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r jsonb;
begin
 select jsonb_build_object('workspaceName',x.name,'records',coalesce((select jsonb_agg(private.privacy_receipt(t) order by t.created_at desc)
 from (select p.* from public.privacy_previews p where p.workspace_id=w and p.agency_id=x.agency_id order by p.created_at desc limit 100)t),'[]'::jsonb))
 into r from public.list_my_workspaces() x where x.id=w and x.role in ('owner','admin','manager','editor');
 if r is null then perform private.record_workspace_denial(w,'privacy_read');end if;return r;
end;$$;
create function public.register_privacy_preview(w uuid,preview_id uuid,source text,masked_hash_arg text,redaction_count_arg integer,signature text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a uuid; actor uuid:=(select auth.uid()); r public.privacy_previews; message text;
begin
 if actor is null then raise exception 'authentication required' using errcode='42501';end if;
 select m.agency_id into a from public.workspace_members m where m.workspace_id=w and m.user_id=actor and m.role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'privacy_preview');return null;end if;
 if preview_id is null or source is null or source not in ('csv','whatsapp','transcript','text','skill_prompt') or masked_hash_arg is null or masked_hash_arg !~ '^[a-f0-9]{64}$' or redaction_count_arg is null or redaction_count_arg<0 or redaction_count_arg>262144 then raise exception 'invalid preview metadata' using errcode='22023';end if;
 message='preview|'||w::text||'|'||actor::text||'|'||preview_id::text||'|'||source||'|'||masked_hash_arg||'|'||redaction_count_arg::text;
 if not private.privacy_valid_signature(message,signature) then raise exception 'invalid server attestation' using errcode='42501';end if;
 insert into public.privacy_previews(id,agency_id,workspace_id,actor_id,source_kind,masked_hash,redaction_count)
 values(preview_id,a,w,actor,source,masked_hash_arg,redaction_count_arg) on conflict(id) do nothing returning * into r;
 if not found then return jsonb_build_object('outcome','conflict');end if;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'privacy_previewed',r.id,jsonb_build_object('masked_hash',r.masked_hash,'redaction_count',r.redaction_count,'external_inference_attempted',false,'raw_identifiers_transmitted',0));
 return jsonb_build_object('outcome','ok','record',private.privacy_receipt(r));
end;$$;
create function public.review_privacy_preview(w uuid,preview_id uuid,masked_hash_arg text,decision text,signature text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a uuid; actor uuid:=(select auth.uid()); r public.privacy_previews; event text; message text;
begin
 if actor is null then raise exception 'authentication required' using errcode='42501';end if;
 select m.agency_id into a from public.workspace_members m where m.workspace_id=w and m.user_id=actor and m.role in ('owner','admin','manager','editor') for share;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'privacy_review',preview_id);return null;end if;
 if decision is null or decision not in ('approve','reject','simulate') or masked_hash_arg is null or masked_hash_arg !~ '^[a-f0-9]{64}$' or preview_id is null then raise exception 'invalid review metadata' using errcode='22023';end if;
 message='review|'||w::text||'|'||actor::text||'|'||preview_id::text||'|'||masked_hash_arg||'|'||decision;
 if not private.privacy_valid_signature(message,signature) then raise exception 'invalid server attestation' using errcode='42501';end if;
 select * into r from public.privacy_previews where id=preview_id and workspace_id=w and agency_id=a and actor_id=actor for update;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'privacy_review',preview_id);return null;end if;
 if r.masked_hash is distinct from masked_hash_arg or r.expires_at<=now() or (decision='simulate' and r.status<>'reviewed') or (decision in ('approve','reject') and r.status<>'pending_review') then return jsonb_build_object('outcome','conflict');end if;
 if decision='simulate' then
   update public.privacy_previews set status='simulated',simulated_at=now() where id=r.id returning * into r;event='privacy_simulated';
 else
   update public.privacy_previews set status=case when decision='approve' then 'reviewed' else 'rejected' end,reviewed_at=now() where id=r.id returning * into r;
   event=case when decision='approve' then 'privacy_reviewed' else 'privacy_rejected' end;
 end if;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,event,r.id,jsonb_build_object('masked_hash',r.masked_hash,'redaction_count',r.redaction_count,'external_inference_attempted',false,'raw_identifiers_transmitted',0));
 return jsonb_build_object('outcome','ok','record',private.privacy_receipt(r));
end;$$;
revoke all on function public.list_workspace_privacy(uuid),public.register_privacy_preview(uuid,uuid,text,text,integer,text),public.review_privacy_preview(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.list_workspace_privacy(uuid),public.register_privacy_preview(uuid,uuid,text,text,integer,text),public.review_privacy_preview(uuid,uuid,text,text,text) to authenticated;
commit;
