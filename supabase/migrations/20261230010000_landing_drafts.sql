begin;
alter table private.workspace_access_denials drop constraint workspace_access_denials_operation_check;
alter table private.workspace_access_denials add constraint workspace_access_denials_operation_check check(operation in
 ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','stack_review','landing_review'));
create or replace function private.record_workspace_denial(w uuid, op text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if (select auth.uid()) is null or w is null or op not in ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','stack_review','landing_review') then raise exception 'invalid audit request';end if;
 if exists (select 1 from public.workspace_members m where m.workspace_id=w and m.user_id=(select auth.uid())
 and (op in ('read','economics_read') or (op='rename' and m.role in ('owner','admin'))
 or (op='economics_save' and m.role in ('owner','admin','manager'))
 or (op in ('approval_read','approval_submit','brain_read','brain_submit','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create') and m.role in ('owner','admin','manager','editor'))
 or (op in ('approval_review','approval_simulate','stack_review','landing_review') and m.role in ('owner','admin','manager'))
 or (op='brain_review' and m.role='owner'))) then return;end if;
 insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation) values((select auth.uid()),w,op);
end;$$;


create table public.landing_drafts(
 id uuid primary key default gen_random_uuid(),agency_id uuid not null,workspace_id uuid not null,
 created_at timestamptz not null default now(),created_by uuid not null references auth.users(id),
 path_id uuid not null,path_hash text not null check(path_hash ~ '^[a-f0-9]{64}$'),
 brain_id uuid not null,brain_hash text not null check(brain_hash ~ '^[a-f0-9]{64}$'),
 format text not null check(format in ('opt_in','workshop','long_form','vsl','local_service')),
 context_json jsonb not null,payload_hash text not null check(payload_hash ~ '^[a-f0-9]{64}$'),
 template_version integer not null default 1 check(template_version=1),
 unique(agency_id,workspace_id,id),foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 foreign key(agency_id,workspace_id,path_id) references public.path_blueprints(agency_id,workspace_id,id),
 foreign key(agency_id,workspace_id,brain_id) references public.brain_releases(agency_id,workspace_id,id)
);
create table public.landing_draft_reviews(
 id uuid primary key default gen_random_uuid(),agency_id uuid not null,workspace_id uuid not null,
 created_at timestamptz not null default now(),created_by uuid not null references auth.users(id),
 draft_id uuid not null,draft_hash text not null check(draft_hash ~ '^[a-f0-9]{64}$'),confirmed_ids integer[] not null,
 foreign key(agency_id,workspace_id,draft_id) references public.landing_drafts(agency_id,workspace_id,id)
);
alter table public.landing_drafts enable row level security;
alter table public.landing_draft_reviews enable row level security;
revoke all on public.landing_drafts,public.landing_draft_reviews from public,anon,authenticated;
grant select on public.landing_drafts,public.landing_draft_reviews to authenticated;
create policy landing_draft_read on public.landing_drafts for select to authenticated using(private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));
create policy landing_review_read on public.landing_draft_reviews for select to authenticated using(private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));
create index landing_drafts_workspace_idx on public.landing_drafts(workspace_id,created_at desc);
create index landing_reviews_draft_idx on public.landing_draft_reviews(draft_id,created_at desc);
create function private.guard_landing_snapshot() returns trigger language plpgsql set search_path='' as $$begin raise exception 'immutable landing draft or review';end;$$;
create trigger landing_draft_immutable before update or delete on public.landing_drafts for each row execute function private.guard_landing_snapshot();
create trigger landing_review_immutable before update or delete on public.landing_draft_reviews for each row execute function private.guard_landing_snapshot();

create function private.landing_json(r public.landing_drafts) returns jsonb language sql stable set search_path='' as $$select to_jsonb(r)-'agency_id'-'workspace_id'$$;
create function private.landing_review_json(r public.landing_draft_reviews) returns jsonb language sql stable set search_path='' as $$select to_jsonb(r)-'agency_id'-'workspace_id'$$;
create function private.landing_compatible(f text,t text) returns boolean language sql immutable set search_path='' as $$
 select case t when 'direct' then f in ('long_form','vsl') when 'lead_magnet' then f in ('opt_in','vsl') when 'workshop' then f='workshop' when 'whatsapp' then f='local_service' when 'call_booking' then f in ('local_service','vsl') when 'ecommerce' then f in ('long_form','vsl') else false end
$$;
create function private.landing_hash(path_id uuid,path_hash text,brain_id uuid,brain_hash text,format text,context jsonb) returns text language sql immutable set search_path='' as $$
 select private.stack_hash(jsonb_build_object('version',1,'path_id',path_id,'path_hash',path_hash,'brain_id',brain_id,'brain_hash',brain_hash,'format',format,'context',context))
$$;
create function private.landing_validate(x jsonb) returns void language plpgsql immutable set search_path='' as $$
declare k text;c jsonb;
begin
 if jsonb_typeof(x) is distinct from 'object' then raise exception 'invalid landing request';end if;
 if (select count(*) from jsonb_object_keys(x))<>6 or not(x ?& array['pathId','pathHash','brainId','brainHash','format','copy']) then raise exception 'invalid landing fields';end if;
 foreach k in array array['pathId','brainId'] loop
   if jsonb_typeof(x->k) is distinct from 'string' or x->>k !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then raise exception 'invalid source id';end if;
 end loop;
 foreach k in array array['pathHash','brainHash'] loop
 if jsonb_typeof(x->k) is distinct from 'string' or x->>k !~ '^[a-f0-9]{64}$' then raise exception 'invalid source hash';end if;end loop;
 if jsonb_typeof(x->'format') is distinct from 'string' or x->>'format' not in ('opt_in','workshop','long_form','vsl','local_service') then raise exception 'invalid format';end if;
 c=x->'copy';if jsonb_typeof(c) is distinct from 'object' then raise exception 'invalid copy';end if;
 if (select count(*) from jsonb_object_keys(c))<>3 or not(c ?& array['audience','offer','faq']) then raise exception 'invalid copy fields';end if;
 foreach k in array array['audience','offer','faq'] loop perform private.stack_text(c->k,2500);end loop;
end;$$;
revoke all on function private.guard_landing_snapshot(),private.landing_json(public.landing_drafts),private.landing_review_json(public.landing_draft_reviews),private.landing_compatible(text,text),private.landing_hash(uuid,text,uuid,text,text,jsonb),private.landing_validate(jsonb) from public,anon,authenticated;
grant execute on function private.landing_json(public.landing_drafts),private.landing_review_json(public.landing_draft_reviews) to authenticated;
create function public.list_landing_studio(w uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r jsonb;
begin
 select jsonb_build_object('workspaceName',x.name,'role',x.role,
 'brain',(select jsonb_build_object('id',b.id,'content_hash',b.content_hash,'version',b.version,'audience',b.answers->'brand_audience','offer',b.answers->'offer_product','faq',b.answers->'faq_common','tone',b.answers->'brand_tone') from public.brain_releases b where b.workspace_id=w and b.agency_id=x.agency_id and b.status='active'),
 'paths',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'payload_hash',p.payload_hash,'funnel_type',p.funnel_type,'headline',p.input_json->'adHeadline','basePaise',p.result_json->'basePaise','tier',p.input_json->'tier') order by p.created_at desc,p.id) from (select q.* from public.path_blueprints q where q.workspace_id=w and q.agency_id=x.agency_id order by q.created_at desc,q.id limit 30)p),'[]'::jsonb),
 'drafts',coalesce((select jsonb_agg(private.landing_json(d) order by d.created_at desc,d.id) from (select q.* from public.landing_drafts q where q.workspace_id=w and q.agency_id=x.agency_id order by q.created_at desc,q.id limit 30)d),'[]'::jsonb),
 'reviews',coalesce((select jsonb_agg(private.landing_review_json(rv) order by rv.created_at desc,rv.id) from (select q.* from public.landing_draft_reviews q where q.workspace_id=w and q.agency_id=x.agency_id order by q.created_at desc,q.id limit 100)rv),'[]'::jsonb)) into r
 from public.list_my_workspaces() x where x.id=w and x.role in ('owner','admin','manager','editor');
 if r is null then perform private.record_workspace_denial(w,'landing_read');end if;return r;
end;$$;
create function public.create_landing_draft(w uuid,x jsonb,privacy_reviewed boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());p public.path_blueprints;b public.brain_releases;r public.landing_drafts;c jsonb;
begin
 if actor is null then raise exception 'authentication required';end if;
 select m.agency_id into a from public.workspace_members m where m.workspace_id=w and m.user_id=actor and m.role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'landing_create');return null;end if;
 if privacy_reviewed is distinct from true then raise exception 'privacy acknowledgment required';end if;
 perform private.landing_validate(x);
 -- Same lock order as Brain publish; hold the active version stable during the snapshot.
 perform 1 from public.workspaces where id=w and agency_id=a for share;
 select * into p from public.path_blueprints where agency_id=a and workspace_id=w and id=(x->>'pathId')::uuid;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'landing_create',(x->>'pathId')::uuid);return null;end if;
 select * into b from public.brain_releases where agency_id=a and workspace_id=w and id=(x->>'brainId')::uuid;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'landing_create',(x->>'brainId')::uuid);return null;end if;
 if b.status<>'active' or b.content_hash is distinct from x->>'brainHash' or b.content_hash is distinct from private.brain_hash(w,b.version,b.answers)
 or p.payload_hash is distinct from x->>'pathHash' or p.payload_hash is distinct from private.stack_hash(jsonb_build_object('version',p.template_version,'input',p.input_json,'type',p.funnel_type,'recommendation',p.recommendation,'result',p.result_json)) then return jsonb_build_object('outcome','conflict');end if;
 if not private.landing_compatible(x->>'format',p.funnel_type) then return jsonb_build_object('outcome','incompatible');end if;
 perform private.stack_text(p.input_json->'adHeadline',200);
 c=jsonb_build_object('headline',p.input_json->'adHeadline','funnelType',p.funnel_type,'basePaise',p.result_json->'basePaise','tier',p.input_json->'tier','brainVersion',b.version,'copy',x->'copy');
 insert into public.landing_drafts(agency_id,workspace_id,created_by,path_id,path_hash,brain_id,brain_hash,format,context_json,payload_hash)
 values(a,w,actor,p.id,p.payload_hash,b.id,b.content_hash,x->>'format',c,private.landing_hash(p.id,p.payload_hash,b.id,b.content_hash,x->>'format',c)) returning * into r;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'landing_draft_created',r.id,jsonb_build_object('payload_hash',r.payload_hash,'path_id',p.id,'brain_id',b.id,'launch_allowed',false));
 return jsonb_build_object('outcome','ok','draft',private.landing_json(r));
end;$$;
create function public.record_landing_draft_review(w uuid,draft_id uuid,expected_hash text,confirmed_ids integer[],acknowledged boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());d public.landing_drafts;r public.landing_draft_reviews;
 manual_ids integer[]:=array[5,6,11,12,23,29,30,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58];
begin
 if actor is null then raise exception 'authentication required';end if;
 select m.agency_id into a from public.workspace_members m where m.workspace_id=w and m.user_id=actor and m.role in ('owner','admin','manager') for share;
 if not found then perform private.record_workspace_denial(w,'landing_review');return null;end if;
 if acknowledged is distinct from true or confirmed_ids is null or cardinality(confirmed_ids)>cardinality(manual_ids) or array_position(confirmed_ids,null) is not null or not(confirmed_ids <@ manual_ids) or (select count(distinct i) from unnest(confirmed_ids)i)<>cardinality(confirmed_ids) then raise exception 'invalid manual check attestations';end if;
 select * into d from public.landing_drafts where id=draft_id and workspace_id=w and agency_id=a;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'landing_review',draft_id);return null;end if;
 if d.payload_hash is distinct from expected_hash or d.payload_hash is distinct from private.landing_hash(d.path_id,d.path_hash,d.brain_id,d.brain_hash,d.format,d.context_json) then return jsonb_build_object('outcome','conflict');end if;
 insert into public.landing_draft_reviews(agency_id,workspace_id,created_by,draft_id,draft_hash,confirmed_ids) values(a,w,actor,d.id,d.payload_hash,confirmed_ids) returning * into r;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'landing_draft_reviewed',d.id,jsonb_build_object('draft_hash',d.payload_hash,'receipt_id',r.id,'manual_count',cardinality(confirmed_ids),'launch_allowed',false));
 return jsonb_build_object('outcome','reviewed','receipt',private.landing_review_json(r));
end;$$;
revoke all on function public.list_landing_studio(uuid),public.create_landing_draft(uuid,jsonb,boolean),public.record_landing_draft_review(uuid,uuid,text,integer[],boolean) from public,anon,authenticated;
grant execute on function public.list_landing_studio(uuid),public.create_landing_draft(uuid,jsonb,boolean),public.record_landing_draft_review(uuid,uuid,text,integer[],boolean) to authenticated;
commit;
