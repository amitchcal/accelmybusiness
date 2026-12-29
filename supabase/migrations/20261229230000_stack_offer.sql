begin;
alter table private.workspace_access_denials drop constraint workspace_access_denials_operation_check;
alter table private.workspace_access_denials add constraint workspace_access_denials_operation_check check(operation in
 ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','stack_review'));
create or replace function private.record_workspace_denial(w uuid, op text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if (select auth.uid()) is null or w is null or op not in ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','stack_review') then raise exception 'invalid audit request';end if;
 if exists (select 1 from public.workspace_members m where m.workspace_id=w and m.user_id=(select auth.uid())
 and (op in ('read','economics_read') or (op='rename' and m.role in ('owner','admin'))
 or (op='economics_save' and m.role in ('owner','admin','manager'))
 or (op in ('approval_read','approval_submit','brain_read','brain_submit','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create') and m.role in ('owner','admin','manager','editor'))
 or (op in ('approval_review','approval_simulate','stack_review') and m.role in ('owner','admin','manager'))
 or (op='brain_review' and m.role='owner'))) then return;end if;
 insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation) values((select auth.uid()),w,op);
end;$$;


create table public.stack_offer_versions(
 id uuid primary key default gen_random_uuid(),agency_id uuid not null,workspace_id uuid not null,
 created_at timestamptz not null default now(),created_by uuid not null references auth.users(id),
 input_json jsonb not null,payload_hash text not null check(payload_hash ~ '^[a-f0-9]{64}$'),
 status text not null default 'pending_review' check(status in ('pending_review','approved','rejected')),
 reviewed_by uuid references auth.users(id),reviewed_at timestamptz,review_checklist jsonb,
 unique(agency_id,workspace_id,id),foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 check((status='pending_review' and reviewed_by is null and reviewed_at is null and review_checklist is null)
 or (status='approved' and reviewed_by is not null and reviewed_at is not null and review_checklist is not null)
 or (status='rejected' and reviewed_by is not null and reviewed_at is not null and review_checklist is null))
);
alter table public.stack_offer_versions enable row level security;
revoke all on public.stack_offer_versions from public,anon,authenticated;
grant select on public.stack_offer_versions to authenticated;
create policy stack_read on public.stack_offer_versions for select to authenticated using(private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));
create index stack_workspace_idx on public.stack_offer_versions(workspace_id,created_at desc);

create function private.stack_text(x jsonb,max_len integer) returns void language plpgsql immutable set search_path='' as $$
declare t text;
begin
 if jsonb_typeof(x) is distinct from 'string' then raise exception 'invalid offer text';end if;
 t=x#>>'{}';
 if t !~ '[^[:space:]]' or char_length(t)>max_len or t ~* '[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}' or t ~ '[0-9]{10,}' then raise exception 'invalid or sensitive offer text';end if;
end;$$;
create function private.stack_integer(x jsonb,minimum bigint,maximum bigint) returns bigint language plpgsql immutable set search_path='' as $$
declare v numeric;
begin
 if jsonb_typeof(x) is distinct from 'number' then raise exception 'invalid offer number';end if;
 v=(x#>>'{}')::numeric;
 if v<>trunc(v) or v<minimum or v>maximum then raise exception 'invalid offer integer';end if;
 return v::bigint;
end;$$;
create function private.validate_stack(x jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare k text;t jsonb;p bigint;c bigint;previous bigint;target bigint;passed boolean;
 keys text[]:=array['offerDoc','audienceProfile','specificOutcome','deliveryScope','assuranceTerms','bonuses','magnet','avatar','goal','interval','container','freeResource','entryOffer','deliveryDays','guarantee','tiers','entryPricePaise','entryCostPaise','targetMarginBps','outcomeScore','likelihoodScore','delayScore','effortScore'];
begin
 if jsonb_typeof(x) is distinct from 'object' then raise exception 'invalid offer';end if;
 if (select count(*) from jsonb_object_keys(x))<>cardinality(keys) or not(x ?& keys) then raise exception 'invalid offer fields';end if;
 foreach k in array keys[1:13] loop
   perform private.stack_text(x->k,case when k in ('offerDoc','audienceProfile') then 12000 when k in ('magnet','avatar','goal','interval','container') then 100 else 2000 end);
 end loop;
 perform private.stack_integer(x->'deliveryDays',1,3650);
 if jsonb_typeof(x->'guarantee') is distinct from 'string' or x->>'guarantee' not in ('none','delivery','revision','refund') then raise exception 'invalid guarantee';end if;
 foreach k in array array['outcomeScore','likelihoodScore','delayScore','effortScore'] loop perform private.stack_integer(x->k,1,10);end loop;
 target=private.stack_integer(x->'targetMarginBps',1,10000);
 p=private.stack_integer(x->'entryPricePaise',1,5000000000);
 c=private.stack_integer(x->'entryCostPaise',0,5000000000);
 previous=p;passed=((p-c)::numeric*10000>=target::numeric*p);
 if jsonb_typeof(x->'tiers') is distinct from 'array' or jsonb_array_length(x->'tiers')<>3 then raise exception 'invalid tiers';end if;
 for t in select value from jsonb_array_elements(x->'tiers') loop
   if jsonb_typeof(t) is distinct from 'object' then raise exception 'invalid tier';end if;
   if (select count(*) from jsonb_object_keys(t))<>3 or not(t ?& array['scope','pricePaise','costPaise']) then raise exception 'invalid tier fields';end if;
   perform private.stack_text(t->'scope',2000);
   p=private.stack_integer(t->'pricePaise',1,5000000000);c=private.stack_integer(t->'costPaise',0,5000000000);
   if p<=previous then raise exception 'prices must increase';end if;
   previous=p;passed=passed and ((p-c)::numeric*10000>=target::numeric*p);
 end loop;
 return passed;
end;$$;
create function private.stack_hash(x jsonb) returns text language sql immutable set search_path='' as $$select encode(sha256(convert_to(x::text,'UTF8')),'hex')$$;
create function private.stack_json(r public.stack_offer_versions) returns jsonb language sql stable set search_path='' as $$select to_jsonb(r)-'agency_id'-'workspace_id'$$;
create function private.guard_stack_version() returns trigger language plpgsql set search_path='' as $$
begin
 if TG_OP='DELETE' then raise exception 'immutable offer';end if;
 if (to_jsonb(new)-'status'-'reviewed_by'-'reviewed_at'-'review_checklist') is distinct from (to_jsonb(old)-'status'-'reviewed_by'-'reviewed_at'-'review_checklist') or old.status<>'pending_review' or new.status not in ('approved','rejected') then raise exception 'immutable offer';end if;
 return new;
end;$$;
create trigger stack_immutable before update or delete on public.stack_offer_versions for each row execute function private.guard_stack_version();
revoke all on function private.stack_text(jsonb,integer),private.stack_integer(jsonb,bigint,bigint),private.validate_stack(jsonb),private.stack_hash(jsonb),private.stack_json(public.stack_offer_versions),private.guard_stack_version() from public,anon,authenticated;
grant execute on function private.stack_json(public.stack_offer_versions) to authenticated;

create function public.list_stack_offers(w uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r jsonb;
begin
 select jsonb_build_object('workspaceName',x.name,'role',x.role,'offers',coalesce((select jsonb_agg(private.stack_json(s) order by s.created_at desc,s.id) from (select q.* from public.stack_offer_versions q where q.workspace_id=w and q.agency_id=x.agency_id order by q.created_at desc,q.id limit 30)s),'[]'::jsonb)) into r
 from public.list_my_workspaces() x where x.id=w and x.role in ('owner','admin','manager','editor');
 if r is null then perform private.record_workspace_denial(w,'stack_read');end if;return r;
end;$$;
create function public.create_stack_offer(w uuid,x jsonb,privacy_reviewed boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r public.stack_offer_versions;
begin
 if actor is null then raise exception 'authentication required';end if;
 select m.agency_id into a from public.workspace_members m where m.workspace_id=w and m.user_id=actor and m.role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'stack_create');return null;end if;
 if privacy_reviewed is distinct from true then raise exception 'privacy acknowledgment required';end if;
 perform private.validate_stack(x);
 insert into public.stack_offer_versions(agency_id,workspace_id,created_by,input_json,payload_hash) values(a,w,actor,x,private.stack_hash(x)) returning * into r;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'stack_created',r.id,jsonb_build_object('payload_hash',r.payload_hash,'external_inference',false));
 return jsonb_build_object('outcome','ok','offer',private.stack_json(r));
end;$$;
create function public.review_stack_offer(w uuid,offer_id uuid,expected_hash text,decision text,checks jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r public.stack_offer_versions;k text;
begin
 if actor is null then raise exception 'authentication required';end if;
 select m.agency_id into a from public.workspace_members m where m.workspace_id=w and m.user_id=actor and m.role in ('owner','admin','manager') for share;
 if not found then perform private.record_workspace_denial(w,'stack_review');return null;end if;
 select * into r from public.stack_offer_versions where id=offer_id and agency_id=a and workspace_id=w for update;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'stack_review',offer_id);return null;end if;
 if r.status<>'pending_review' or r.payload_hash is distinct from expected_hash or r.payload_hash is distinct from private.stack_hash(r.input_json) then return jsonb_build_object('outcome','conflict');end if;
 if decision='approve' then
   if jsonb_typeof(checks) is distinct from 'object' then raise exception 'checklist required';end if;
   if (select count(*) from jsonb_object_keys(checks))<>5 then raise exception 'invalid checklist';end if;
   foreach k in array array['sourceEvidence','controlledPromise','clearTerms','costsAndMargins','honestPricing'] loop if checks->k is distinct from 'true'::jsonb then raise exception 'all checks required';end if;end loop;
   if not private.validate_stack(r.input_json) then return jsonb_build_object('outcome','margin_blocked');end if;
 elsif decision='reject' then
   if checks is not null then raise exception 'invalid rejection';end if;
 else raise exception 'invalid decision';end if;
 update public.stack_offer_versions set status=case when decision='approve' then 'approved' else 'rejected' end,reviewed_by=actor,reviewed_at=now(),review_checklist=checks where id=r.id returning * into r;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'stack_'||r.status,r.id,jsonb_build_object('payload_hash',r.payload_hash,'internal_review_only',true));
 return jsonb_build_object('outcome','ok','offer',private.stack_json(r));
end;$$;
revoke all on function public.list_stack_offers(uuid),public.create_stack_offer(uuid,jsonb,boolean),public.review_stack_offer(uuid,uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.list_stack_offers(uuid),public.create_stack_offer(uuid,jsonb,boolean),public.review_stack_offer(uuid,uuid,text,text,jsonb) to authenticated;
commit;
