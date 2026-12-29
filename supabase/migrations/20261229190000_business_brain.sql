-- US-2.1: four-organ versioned knowledge base. Local deterministic lexical vectors only.
begin;
create table public.brain_releases(
 id uuid primary key default gen_random_uuid(), agency_id uuid not null, workspace_id uuid not null,
 version integer not null check(version>0), status text not null default 'pending_review' check(status in ('pending_review','active','archived','rejected')),
 answers jsonb not null, content_hash text not null check(content_hash ~ '^[a-f0-9]{64}$'),
 submitted_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
 reviewed_by uuid references auth.users(id), reviewed_at timestamptz,
 unique(agency_id,workspace_id,id),unique(agency_id,workspace_id,version),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 check((status='pending_review' and reviewed_by is null and reviewed_at is null) or(status<>'pending_review' and reviewed_by is not null and reviewed_at is not null))
);
alter table public.brain_releases enable row level security;
revoke all on public.brain_releases from public,anon,authenticated;
grant select on public.brain_releases to authenticated;
create policy brain_release_read on public.brain_releases for select to authenticated using(private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));
create unique index brain_one_active on public.brain_releases(workspace_id) where status='active';
create unique index brain_one_pending on public.brain_releases(workspace_id) where status='pending_review';
alter table public.business_brain_docs add column release_id uuid;
alter table public.business_brain_docs add foreign key(agency_id,workspace_id,release_id) references public.brain_releases(agency_id,workspace_id,id);
alter table public.brain_chunks add column fact_key text;
alter table public.brain_chunks add column fact_answer text;
create unique index brain_fact_per_doc on public.brain_chunks(doc_id,fact_key) where fact_key is not null;
grant usage on schema extensions to authenticated;
create index brain_local_vector_hnsw on public.brain_chunks using hnsw (embedding extensions.vector_cosine_ops) where fact_key is not null;

alter table private.workspace_access_denials drop constraint workspace_access_denials_operation_check;
alter table private.workspace_access_denials add constraint workspace_access_denials_operation_check check(operation in
 ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress'));
create or replace function private.record_workspace_denial(w uuid, op text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if (select auth.uid()) is null or w is null or op not in ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress') then raise exception 'invalid audit request'; end if;
 if exists (select 1 from public.workspace_members m where m.workspace_id=w and m.user_id=(select auth.uid())
 and (op in ('read','economics_read') or (op='rename' and m.role in ('owner','admin'))
 or (op='economics_save' and m.role in ('owner','admin','manager'))
 or (op in ('approval_read','approval_submit','brain_read','brain_submit','brain_search','brain_stress') and m.role in ('owner','admin','manager','editor'))
 or (op in ('approval_review','approval_simulate') and m.role in ('owner','admin','manager'))
 or (op='brain_review' and m.role='owner'))) then return; end if;
 insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation) values((select auth.uid()),w,op);
end;
$$;
-- Stable interview schema, no LLM or external service calls.
create function private.brain_questions() returns table(idx integer,fact_key text,organ text,prompt text)
language sql immutable security invoker set search_path = '' as $$
 values
 (1,'brand_audience','brand_voice','Who do you serve, and what outcome do they need?'),
 (2,'brand_tone','brand_voice','What brand voice, tone and wording should we use or avoid?'),
 (3,'offer_product','offer','What product or service is offered, and what is included?'),
 (4,'offer_price','offer','What is the exact price, currency, taxes and any payment terms?'),
 (5,'offer_proof','offer','What verified evidence or proof can we use? State Not documented if none.'),
 (6,'faq_common','faq_objections','What are the most common customer questions and verified answers?'),
 (7,'objection_response','faq_objections','What objections occur, and what truthful response should we give?'),
 (8,'sop_delivery','sop','What are the steps for delivering the product or service?'),
 (9,'sop_quality','sop','What checks, escalation rules and quality standards apply?');
$$;
create function private.brain_tokens(t text) returns table(token text)
language sql immutable security invoker set search_path = '' as $$
 select distinct word from regexp_split_to_table(lower(t),'[^[:alnum:]]+') as word
 where char_length(word)>1 and word not in ('the','and','are','what','for','with','you','how','can','of','to','is','it','in','or','do','we','a','an','our','your','this','that');
$$;
-- Local feature hashing: deterministic token presence vectors; not semantic provider embeddings.
create function private.brain_vector(t text) returns extensions.vector
language sql immutable security invoker set search_path = '' as $$
 select array(select case when i in (select 1+(('x'||substr(md5(token),1,4))::bit(16)::integer % 1536) from private.brain_tokens(t)) then 1::real else 0::real end from generate_series(1,1536) i)::extensions.vector;
$$;
create function private.brain_hash(w uuid,v integer,x jsonb) returns text
language sql immutable security invoker set search_path = '' as $$
 select encode(sha256(convert_to(jsonb_build_object('workspace',w,'version',v,'answers',x)::text,'UTF8')),'hex');
$$;
create function private.brain_normalize(x jsonb) returns jsonb
language plpgsql immutable security invoker set search_path = '' as $$
declare q record; result jsonb:='{}';
begin
 if jsonb_typeof(x) is distinct from 'object' then raise exception 'invalid interview' using errcode='22023';end if;
 if (select count(*) from jsonb_object_keys(x))<>9 then raise exception 'nine answers required' using errcode='22023';end if;
 for q in select * from private.brain_questions() loop
  if jsonb_typeof(x->q.fact_key) is distinct from 'string' or char_length(x->>q.fact_key)>2500 or (x->>q.fact_key) !~ '[^[:space:]]' then raise exception 'invalid interview answer' using errcode='22023';end if;
  result=result||jsonb_build_object(q.fact_key,btrim(x->>q.fact_key));
 end loop;
 return result;
end;
$$;
revoke all on function private.brain_questions(),private.brain_tokens(text),private.brain_vector(text),private.brain_hash(uuid,integer,jsonb),private.brain_normalize(jsonb) from public,anon,authenticated;
grant execute on function private.brain_questions(),private.brain_tokens(text),private.brain_vector(text) to authenticated;
-- Immutable release contents and sign-off; only allowed state transitions.
create function private.guard_brain_release() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='DELETE' then raise exception 'brain releases immutable';end if;
 if (new.id,new.agency_id,new.workspace_id,new.version,new.answers,new.content_hash,new.submitted_by,new.created_at) is distinct from (old.id,old.agency_id,old.workspace_id,old.version,old.answers,old.content_hash,old.submitted_by,old.created_at) then raise exception 'brain release content immutable';end if;
 if old.status='pending_review' and new.status in ('active','rejected') and new.reviewed_by is not null and new.reviewed_at is not null then return new;end if;
 if old.status='active' and new.status='archived' and (new.reviewed_by,new.reviewed_at) is not distinct from(old.reviewed_by,old.reviewed_at) then return new;end if;
 raise exception 'invalid brain release transition';
end;$$;
revoke all on function private.guard_brain_release() from public,anon,authenticated;
create trigger brain_release_guard before update or delete on public.brain_releases for each row execute function private.guard_brain_release();
-- Existing legacy documents are not used by the v1 release pipeline.
create function private.guard_brain_document() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='DELETE' then if old.release_id is not null then raise exception 'brain document immutable';end if;return old;end if;
 if old.release_id is not null or new.release_id is not null then
   if (new.id,new.agency_id,new.workspace_id,new.organ,new.version,new.content_md,new.release_id,new.created_at) is distinct from(old.id,old.agency_id,old.workspace_id,old.organ,old.version,old.content_md,old.release_id,old.created_at) then raise exception 'brain document immutable';end if;
 end if;return new;
end;$$;
create trigger brain_doc_guard before update or delete on public.business_brain_docs for each row execute function private.guard_brain_document();
create function private.guard_brain_chunk() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.fact_key is not null then raise exception 'brain chunk immutable';end if;
 if tg_op='DELETE' then return old;end if;
 if new.fact_key is not null then raise exception 'cannot convert legacy chunk';end if;return new;
end;$$;
create trigger brain_chunk_guard before update or delete on public.brain_chunks for each row execute function private.guard_brain_chunk();
revoke all on function private.guard_brain_document(),private.guard_brain_chunk() from public,anon,authenticated;

create function public.list_workspace_brain(w uuid) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare r jsonb;
begin
 select jsonb_build_object('workspaceName',x.name,'role',x.role,'releases',
 coalesce((select jsonb_agg(to_jsonb(s) order by s.version desc) from
 (select b.id,b.version,b.status,b.answers,b.content_hash,b.created_at,b.submitted_by,b.reviewed_by,b.reviewed_at from public.brain_releases b where b.workspace_id=w and b.agency_id=x.agency_id order by (b.status in ('active','pending_review')) desc,b.version desc limit 50)s),'[]'::jsonb))
 into r from public.list_my_workspaces() x where x.id=w and x.role in ('owner','admin','manager','editor');
 if r is null then perform private.record_workspace_denial(w,'brain_read');end if;return r;
end;$$;
create function private.brain_release_json(r public.brain_releases) returns jsonb
language sql immutable security invoker set search_path='' as $$ select to_jsonb(r)-'agency_id'-'workspace_id';$$;
revoke all on function private.brain_release_json(public.brain_releases) from public,anon,authenticated;

create function public.submit_workspace_brain(w uuid,x jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a uuid; actor uuid:=(select auth.uid()); v integer; h text; r public.brain_releases; o text; d uuid; q record;
begin
 if actor is null then raise exception 'authentication required' using errcode='42501';end if;
 select m.agency_id into a from public.workspace_members m where m.workspace_id=w and m.user_id=actor and m.role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'brain_submit');return null;end if;
 perform 1 from public.workspaces where id=w and agency_id=a for update;
 if exists(select 1 from public.brain_releases where workspace_id=w and status='pending_review') then return jsonb_build_object('outcome','conflict');end if;
 x=private.brain_normalize(x);
 select greatest(coalesce((select max(version) from public.brain_releases where workspace_id=w),0),coalesce((select max(version) from public.business_brain_docs where workspace_id=w),0))+1 into v;
 h=private.brain_hash(w,v,x);
 insert into public.brain_releases(agency_id,workspace_id,version,answers,content_hash,submitted_by) values(a,w,v,x,h,actor) returning * into r;
 foreach o in array array['brand_voice','offer','faq_objections','sop'] loop
   insert into public.business_brain_docs(agency_id,workspace_id,organ,version,is_active,content_md,release_id)
   values(a,w,o,v,false,(select string_agg(bq.prompt||E'\n'||(x->>bq.fact_key),E'\n\n' order by bq.idx) from private.brain_questions() bq where bq.organ=o),r.id) returning id into d;
   for q in select * from private.brain_questions() k where k.organ=o order by k.idx loop
     insert into public.brain_chunks(agency_id,workspace_id,doc_id,chunk_index,content,embedding,fact_key,fact_answer)
     values(a,w,d,q.idx,q.prompt||E'\n'||(x->>q.fact_key),private.brain_vector(q.prompt||' '||(x->>q.fact_key)),q.fact_key,x->>q.fact_key);
   end loop;
 end loop;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'brain_submitted',r.id,jsonb_build_object('content_hash',h,'version',v,'index_mode','local_lexical'));
 return jsonb_build_object('outcome','ok','release',private.brain_release_json(r));
end;$$;

create function public.review_workspace_brain(w uuid,release_id_arg uuid,operation text,expected_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a uuid; actor uuid:=(select auth.uid()); r public.brain_releases; event text;
begin
 if actor is null then raise exception 'authentication required' using errcode='42501';end if;
 if operation is null or operation not in ('publish','reject') or expected_hash is null or expected_hash !~ '^[a-f0-9]{64}$' then raise exception 'invalid review' using errcode='22023';end if;
 select m.agency_id into a from public.workspace_members m where m.workspace_id=w and m.user_id=actor and m.role='owner' for share;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'brain_review',release_id_arg);return null;end if;
 perform 1 from public.workspaces where id=w and agency_id=a for update;
 select * into r from public.brain_releases where workspace_id=w and agency_id=a and id=release_id_arg for update;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'brain_review',release_id_arg);return null;end if;
 if r.status<>'pending_review' or r.content_hash is distinct from expected_hash or r.content_hash is distinct from private.brain_hash(w,r.version,r.answers) then return jsonb_build_object('outcome','conflict');end if;
 if operation='publish' then
   if (select count(*) from public.business_brain_docs d where d.release_id=r.id and d.workspace_id=w and d.agency_id=a)<>4 or
     (select count(*) from public.brain_chunks c join public.business_brain_docs d on d.id=c.doc_id and d.agency_id=c.agency_id and d.workspace_id=c.workspace_id where d.release_id=r.id and d.workspace_id=w and c.embedding is not null and c.fact_key is not null)<>9
     then raise exception 'incomplete index';end if;
   update public.brain_releases set status='archived' where workspace_id=w and agency_id=a and status='active';
   update public.business_brain_docs set is_active=false where workspace_id=w and agency_id=a and is_active and organ in ('brand_voice','offer','faq_objections','sop');
   update public.business_brain_docs set is_active=true where release_id=r.id and workspace_id=w and agency_id=a;
   update public.brain_releases set status='active',reviewed_by=actor,reviewed_at=now() where id=r.id returning * into r;
   event='brain_published';
 else
   update public.brain_releases set status='rejected',reviewed_by=actor,reviewed_at=now() where id=r.id returning * into r;event='brain_rejected';
 end if;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,event,r.id,jsonb_build_object('content_hash',r.content_hash,'version',r.version));
 return jsonb_build_object('outcome','ok','release',private.brain_release_json(r));
end;$$;

-- Active-only exact facts; used by deterministic stress test and later skills.
create function public.get_brain_fact(w uuid,k text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare r jsonb;
begin
 if not exists(select 1 from public.list_my_workspaces() x where x.id=w and x.role in ('owner','admin','manager','editor')) then perform private.record_workspace_denial(w,'brain_search');return null;end if;
 select jsonb_build_object('organ',d.organ,'factKey',c.fact_key,'version',b.version,'answer',c.fact_answer,'docId',d.id)
 into r from public.brain_releases b join public.business_brain_docs d on d.release_id=b.id and d.agency_id=b.agency_id and d.workspace_id=b.workspace_id
 join public.brain_chunks c on c.doc_id=d.id and c.agency_id=d.agency_id and c.workspace_id=d.workspace_id
 where b.workspace_id=w and b.status='active' and d.is_active and c.fact_key=k;
 return r;
end;$$;
create function public.search_workspace_brain(w uuid,query text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare qv extensions.vector; r jsonb;
begin
 if not exists(select 1 from public.list_my_workspaces() x where x.id=w and x.role in ('owner','admin','manager','editor')) then perform private.record_workspace_denial(w,'brain_search');return null;end if;
 if query is null or char_length(query)>500 or query !~ '[^[:space:]]' then raise exception 'invalid query' using errcode='22023';end if;
 if not exists(select 1 from private.brain_tokens(query)) then return '[]'::jsonb;end if;
 qv=private.brain_vector(query);
 select coalesce(jsonb_agg(to_jsonb(t) order by t.score desc,t."docId"),'[]'::jsonb) into r from
 (select d.organ,c.fact_key as "factKey",b.version,c.fact_answer as answer,d.id as "docId",1-(c.embedding operator(extensions.<=>) qv) as score
 from public.brain_releases b join public.business_brain_docs d on d.release_id=b.id and d.agency_id=b.agency_id and d.workspace_id=b.workspace_id
 join public.brain_chunks c on c.doc_id=d.id and c.agency_id=d.agency_id and c.workspace_id=d.workspace_id
 where b.workspace_id=w and b.status='active' and d.is_active and c.fact_key is not null and c.embedding is not null
 and exists(select 1 from private.brain_tokens(query) q join private.brain_tokens(c.content) z using(token))
 and 1-(c.embedding operator(extensions.<=>) qv)>=0.15
 order by c.embedding operator(extensions.<=>) qv,d.id limit 5)t;
 return r;
end;$$;
create function public.stress_workspace_brain(w uuid) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare b public.brain_releases; q record; fact jsonb; items jsonb:='[]'; passed integer:=0; ok boolean; expected text;
begin
 if not exists(select 1 from public.list_my_workspaces() x where x.id=w and x.role in ('owner','admin','manager','editor')) then perform private.record_workspace_denial(w,'brain_stress');return null;end if;
 select * into b from public.brain_releases where workspace_id=w and status='active';
 if not found then return jsonb_build_object('version',null,'passed',0,'total',10,'items','[]'::jsonb);end if;
 for q in select * from private.brain_questions() order by idx loop
   fact=public.get_brain_fact(w,q.fact_key);expected=b.answers->>q.fact_key;
   ok=coalesce(fact->>'answer'=expected and (fact->>'version')::integer=b.version,false);
   if ok then passed=passed+1;end if;
   items=items||jsonb_build_array(jsonb_build_object('question',q.prompt,'key',q.fact_key,'expected',expected,'answer',fact->>'answer','pass',ok,'docId',fact->>'docId'));
 end loop;
 fact=public.get_brain_fact(w,'__undocumented_stress_fact__');ok=fact is null;
 if ok then passed=passed+1;end if;
 items=items||jsonb_build_array(jsonb_build_object('question','What is the deliberately unrecorded stress-test fact?','key','__undocumented_stress_fact__','expected',null,'answer',fact->>'answer','pass',ok,'docId',fact->>'docId'));
 return jsonb_build_object('version',b.version,'passed',passed,'total',10,'items',items);
end;$$;
revoke all on function public.list_workspace_brain(uuid),public.submit_workspace_brain(uuid,jsonb),public.review_workspace_brain(uuid,uuid,text,text),public.get_brain_fact(uuid,text),public.search_workspace_brain(uuid,text),public.stress_workspace_brain(uuid) from public,anon,authenticated;
grant execute on function public.list_workspace_brain(uuid),public.submit_workspace_brain(uuid,jsonb),public.review_workspace_brain(uuid,uuid,text,text),public.get_brain_fact(uuid,text),public.search_workspace_brain(uuid,text),public.stress_workspace_brain(uuid) to authenticated;
commit;
