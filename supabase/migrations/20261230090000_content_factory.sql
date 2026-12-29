begin;
alter table private.workspace_access_denials drop constraint workspace_access_denials_operation_check;
alter table private.workspace_access_denials add constraint workspace_access_denials_operation_check check(operation in
 ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run','seo_read','seo_review','geo_read','geo_review','content_read','content_create','content_review','content_schedule','stack_review','landing_review','micro_review','compliance_review'));
create or replace function private.record_workspace_denial(w uuid, op text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if (select auth.uid()) is null or w is null or op not in ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run','seo_read','seo_review','geo_read','geo_review','content_read','content_create','content_review','content_schedule','stack_review','landing_review','micro_review','compliance_review') then raise exception 'invalid audit request';end if;
 if exists (select 1 from public.workspace_members m where m.workspace_id=w and m.user_id=(select auth.uid())
 and (op in ('read','economics_read') or (op='rename' and m.role in ('owner','admin'))
 or (op='economics_save' and m.role in ('owner','admin','manager'))
 or (op in ('approval_read','approval_submit','brain_read','brain_submit','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run','seo_read','geo_read','content_read','content_create') and m.role in ('owner','admin','manager','editor'))
 or (op in ('approval_review','approval_simulate','stack_review','landing_review','micro_review','compliance_review','seo_review','geo_review','content_review','content_schedule') and m.role in ('owner','admin','manager'))
 or (op='brain_review' and m.role='owner'))) then return;end if;
 insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation) values((select auth.uid()),w,op);
end;$$;







-- US-6.3: one immutable source package, one internal mother anchor and 12 child calendar drafts.
create function private.content_norm(t text) returns text language sql immutable set search_path='' as $$select lower(btrim(regexp_replace(t,'[^[:alnum:]]+',' ','g')))$$;
create function private.content_banned(x jsonb) returns jsonb language sql immutable set search_path='' as $$
 select to_jsonb(array(select distinct private.content_norm(t) from unnest(array['guarantee','guaranteed','guarantees','revolutionary','game changer','unbelievable','best ever','miracle','instant results','risk free','secret hack','ultimate','unbeatable','life changing']||(array(select jsonb_array_elements_text(x->'bannedTerms'))))t order by private.content_norm(t)))
$$;
create function private.content_has_banned(t text,terms jsonb) returns boolean language sql immutable set search_path='' as $$
 select exists(select 1 from jsonb_array_elements_text(terms)b where position(' '||b||' ' in ' '||private.content_norm(t)||' ')>0)
$$;
-- Conservative screen for obvious email, sensitive ID/phone-like strings and labeled secrets.
create function private.content_private(t text) returns boolean language sql immutable set search_path='' as $$
 select t~* '[A-Z0-9._%+-]+@[A-Z0-9.-]+[.][A-Z]{2,}' or t~ '([0-9][ -]?){10,}' or t~* '(password|api[ _-]?key|access[ _-]?token|secret|authorization)[[:space:]]*[:=]' or t~* '\m[A-Z]{5}[0-9]{4}[A-Z]\M'
$$;
create function private.content_validate(x jsonb) returns void language plpgsql immutable set search_path='' as $$
declare s jsonb;t text;start_n integer;end_n integer;prev_end integer:=-1;
begin
 if jsonb_typeof(x) is distinct from 'object' or (select count(*) from jsonb_object_keys(x))<>9 or not(x ?& array['brandId','brandHash','requestKey','topic','mode','sourceRef','segments','bannedTerms','authorized']) or x->'authorized' is distinct from 'true'::jsonb then raise exception 'invalid content input';end if;
 if jsonb_typeof(x->'brandId') is distinct from 'string' or (x->>'brandId')!~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or jsonb_typeof(x->'requestKey') is distinct from 'string' or (x->>'requestKey')!~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or jsonb_typeof(x->'brandHash') is distinct from 'string' or (x->>'brandHash')!~ '^[a-f0-9]{64}$' then raise exception 'invalid content reference';end if;
 if jsonb_typeof(x->'topic') is distinct from 'string' or char_length(btrim(x->>'topic')) not between 1 and 120 or (x->>'topic')~ '[[:cntrl:]]' or private.content_private(x->>'topic') or jsonb_typeof(x->'sourceRef') is distinct from 'string' or char_length(x->>'sourceRef')>400 or (x->>'sourceRef')~ '[[:cntrl:]]' or private.content_private(x->>'sourceRef') or jsonb_typeof(x->'mode') is distinct from 'string' or x->>'mode' not in ('brief','transcript') then raise exception 'invalid content topic or source';end if;
 if jsonb_typeof(x->'segments') is distinct from 'array' or jsonb_array_length(x->'segments')>12 or jsonb_typeof(x->'bannedTerms') is distinct from 'array' or jsonb_array_length(x->'bannedTerms')>20 then raise exception 'invalid source list';end if;
 if jsonb_array_length(x->'segments')>0 and btrim(x->>'sourceRef')='' then raise exception 'source reference required';end if;
 for s in select value from jsonb_array_elements(x->'bannedTerms') loop
 if jsonb_typeof(s) is distinct from 'string' or char_length(s#>>'{}') not between 1 and 60 or (s#>>'{}')!~ '^[a-z0-9]+([ -][a-z0-9]+)*$' then raise exception 'invalid banned term';end if;end loop;
 if (select count(distinct private.content_norm(v)) from jsonb_array_elements_text(x->'bannedTerms')v)<>jsonb_array_length(x->'bannedTerms') then raise exception 'duplicate banned terms';end if;
 for s in select value from jsonb_array_elements(x->'segments') loop
 if jsonb_typeof(s) is distinct from 'object' or (select count(*) from jsonb_object_keys(s))<>3 or not(s ?& array['text','startSec','endSec']) or jsonb_typeof(s->'text') is distinct from 'string' then raise exception 'invalid segment';end if;
 t=s->>'text';
 if char_length(btrim(t)) not between 1 and 700 or cardinality(regexp_split_to_array(btrim(t),'[[:space:]]+'))>65 or t~ '[[:cntrl:]]' or private.content_private(t) then raise exception 'invalid or potentially private excerpt';end if;
 if s->'startSec'='null'::jsonb and s->'endSec'='null'::jsonb then continue;end if;
 if x->>'mode'<>'transcript' or jsonb_typeof(s->'startSec') is distinct from 'number' or jsonb_typeof(s->'endSec') is distinct from 'number' or (s->>'startSec')!~ '^[0-9]{1,5}$' or (s->>'endSec')!~ '^[0-9]{1,5}$' then raise exception 'invalid timecode';end if;
 start_n=(s->>'startSec')::integer;end_n=(s->>'endSec')::integer;
 if start_n<prev_end or start_n<0 or end_n<=start_n or end_n>86400 then raise exception 'invalid time range';end if;prev_end=end_n;
 end loop;
 if (select count(distinct private.content_norm(value->>'text')) from jsonb_array_elements(x->'segments'))<>jsonb_array_length(x->'segments') then raise exception 'duplicate excerpts';end if;
end;$$;
create function private.content_asset(k text,h text,body text,c text,r text,idx integer[],d integer) returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_object('kind',k,'hook',h,'script',h||E'\n\n'||body||E'\n\n'||c,'cta',c,'reason',r,'sourceIndexes',to_jsonb(idx),'dayOffset',d)
$$;
create function private.content_plan(x jsonb,b jsonb) returns jsonb language plpgsql immutable set search_path='' as $$
declare t text:=btrim(x->>'topic');terms jsonb:=private.content_banned(x);a jsonb:='[]';g jsonb:='[]';timeline jsonb:='[]';texts text[]:=array[]::text[];seg jsonb;raw text;v text;h text;c text;body text;all_text text;seq integer:=0;i integer;n integer;secs integer;cursor_s integer:=0;voice text;style text;idx integer[];hooks text[];ctas text[];reasons text[];days integer[];kinds text[];source_start integer;source_end integer;
begin
 perform private.content_validate(x);
 if private.content_has_banned(t,terms) or t~* '\[(DATA NEEDED|TBD|PLACEHOLDER)\]' then raise exception 'topic contains blocked wording or placeholder';end if;
 voice=case when b->>'brand_tone'~* '\m(formal|professional)\M' then 'professional' when b->>'brand_tone'~* '\m(friendly|conversational|warm)\M' then 'conversational' else 'plain' end;
 style=case voice when 'professional' then 'Review' when 'conversational' then 'Let us look at' else 'Consider' end;
 for seg in select value from jsonb_array_elements(x->'segments') loop
 seq=seq+1;raw=btrim(seg->>'text');
 if private.content_has_banned(raw,terms) or raw~* '\[(DATA NEEDED|TBD|PLACEHOLDER|CITATION NEEDED)\]' then v='[DATA NEEDED]';g=g||jsonb_build_array('Excerpt '||seq||' needs a verified replacement without blocked wording.');else v=raw;end if;texts=array_append(texts,v);
 end loop;
 n=cardinality(texts);
 if n>0 and (x->>'sourceRef')~* '\[(DATA NEEDED|TBD|PLACEHOLDER|CITATION NEEDED)\]' then g=g||jsonb_build_array('Supply a verified source reference.');end if;
 if n<4 then g=g||jsonb_build_array('Supply at least four distinct factual excerpts.');end if;
 if n=0 then idx=array[]::integer[];else idx=array(select generate_series(1,n));end if;
 while cardinality(texts)<4 loop texts=array_append(texts,'[DATA NEEDED]');end loop;
 all_text=array_to_string(texts,E'\n\n');
 h=style||' '||t||': what should a viewer understand first?';c='Write down the main question to explore next.';
 body='Retention: Follow the source points in order.'||E'\n\n'||'Reward: '||all_text||E'\n\n'||'Segue: Bring the explanation back to '||t||'.';
 a=a||jsonb_build_array(private.content_asset('youtube',h,body,c,'A question gives the viewer a practical next step.',idx,0));
 secs=greatest(1,ceil(cardinality(regexp_split_to_array(h,'[[:space:]]+'))*60.0/130)::integer);
 timeline=timeline||jsonb_build_array(jsonb_build_object('label','Record hook','startSec',0,'endSec',secs,'sourceStartSec',null,'sourceEndSec',null));cursor_s=secs;
 for i in 1..cardinality(texts) loop
   v=texts[i];seg=x->'segments'->(i-1);
   source_start=case when v='[DATA NEEDED]' then null else (seg->>'startSec')::integer end;source_end=case when v='[DATA NEEDED]' then null else (seg->>'endSec')::integer end;
   secs=greatest(1,ceil(cardinality(regexp_split_to_array(v,'[[:space:]]+'))*60.0/130)::integer);
   timeline=timeline||jsonb_build_array(jsonb_build_object('label','Excerpt '||i,'startSec',cursor_s,'endSec',cursor_s+secs,'sourceStartSec',source_start,'sourceEndSec',source_end));cursor_s=cursor_s+secs;
 end loop;
 secs=greatest(1,ceil(cardinality(regexp_split_to_array(c,'[[:space:]]+'))*60.0/130)::integer);
 timeline=timeline||jsonb_build_array(jsonb_build_object('label','Record closing CTA','startSec',cursor_s,'endSec',cursor_s+secs,'sourceStartSec',null,'sourceEndSec',null));
 hooks=array['What is the starting point for '||t||'?','What should a viewer examine about '||t||'?','Which detail deserves attention in '||t||'?','What question remains about '||t||'?'];
 ctas=array['Save this point for later.','Note how this point relates to your situation.','Share this point with someone studying the topic.','Keep this question for your next discussion.'];
 reasons=array['A saved reference supports later recall.','Reflection connects the source to a decision.','Sharing supports a relevant discussion.','A question supports informed follow-up.'];
 for i in 1..4 loop
 h=hooks[i];c=ctas[i];
 a=a||jsonb_build_array(jsonb_build_object('kind','reel_'||i,'hook',h,'script',h||E'\n\n'||texts[i]||E'\n\n'||c||E'\n\n'||'Loop back: '||h,'cta',c,'reason',reasons[i],'sourceIndexes',to_jsonb(case when i<=n then array[i] else array[]::integer[] end),'dayOffset',i));
 end loop;
 h='Four source points to review about '||t;
 body='Slide 1: '||h||E'\n'||'Slide 2: '||texts[1]||E'\n'||'Slide 3: '||texts[2]||E'\n'||'Slide 4: '||texts[3]||E'\n'||'Slide 5: '||texts[4]||E'\n'||'Slide 6: Closing action below.';
 a=a||jsonb_build_array(private.content_asset('carousel',h,body,'Save the carousel as a reference.','A saved set keeps the related points together.',array(select generate_series(1,least(4,n))),2));
 h='Which aspect of '||t||' needs more explanation?';
 body='Poll choices:'||E'\n'||'What it means'||E'\n'||'How it works'||E'\n'||'What to compare'||E'\n'||'What to check next';
 a=a||jsonb_build_array(private.content_asset('community_poll',h,body,'Vote for the aspect you want covered.','Responses help select a follow-up topic.',array[]::integer[],3));
 h='A five-frame look at '||t;
 body='Frame 1: '||h||E'\n'||'Frame 2: '||texts[1]||E'\n'||'Frame 3: '||texts[2]||E'\n'||'Frame 4: '||texts[3]||E'\n'||'Frame 5: Closing action below.';
 a=a||jsonb_build_array(private.content_asset('story_sequence',h,body,'Reply with your main question.','The question identifies what needs clarification.',array(select generate_series(1,least(3,n))),4));
 a=a||jsonb_build_array(private.content_asset('whatsapp','A short note on '||t,texts[2],'Reply with a question if this is relevant.','A voluntary reply avoids assuming interest.',case when n>=2 then array[2] else array[]::integer[] end,5));
 a=a||jsonb_build_array(private.content_asset('blog_intro','Understanding '||t||': a starting point',texts[1]||E'\n\n'||texts[3],'Use these points to frame your next reading.','The introduction gives a reading direction.',array(select q.val from unnest(array[1,3])q(val) where q.val<=n),6));
 -- Planned read-aloud timeline, not observed recording time. Supplied source timecodes are separate.
 select string_agg((q.node->>'startSec')||'s–'||(q.node->>'endSec')||'s | '||(q.node->>'label')||' | '||case when q.node->'sourceStartSec'='null'::jsonb then 'source timing unverified / record new' else 'source '||(q.node->>'sourceStartSec')||'s–'||(q.node->>'sourceEndSec')||'s' end,E'\n' order by q.ord) into body from jsonb_array_elements(timeline) with ordinality q(node,ord);
 a=a||jsonb_build_array(private.content_asset('edit_plan','Production outline for '||t,'CapCut / Premiere estimated assembly at 130 words/minute. Verify actual source cuts and sync. Use original or licensed visuals; no supplied audio generated.'||E'\n'||body,'Check the timing against the recording.','Timing verification prevents unsupported cut instructions.',idx,null));
 a=a||jsonb_build_array(private.content_asset('social_caption','One point worth revisiting on '||t,texts[4],'Save this note for your next review.','The caption offers a standalone reference.',case when n>=4 then array[4] else array[]::integer[] end,6));
 if jsonb_array_length(a)<>12 or (select count(distinct value->>'hook') from jsonb_array_elements(a))<>12 or exists(select 1 from jsonb_array_elements(a) q(node) where private.content_has_banned(q.node->>'script',terms) or private.content_has_banned(q.node->>'reason',terms)) then raise exception 'template conflicts with banned wording';end if;
 return jsonb_build_object('assets',a,'voiceMode',voice,'brandGuidance',jsonb_build_object('audience',b->>'brand_audience','tone',b->>'brand_tone'),'gaps',g,'bannedTerms',terms,'estimatedTimeline',timeline,'externalInference',false);
end;$$;
create table public.content_packages(
 id uuid primary key default gen_random_uuid(),agency_id uuid not null,workspace_id uuid not null,
 created_at timestamptz not null default now(),created_by uuid not null references auth.users(id),request_key uuid not null,
 brand_id uuid not null,brand_hash text not null check(brand_hash~'^[a-f0-9]{64}$'),brand_version integer not null check(brand_version>0),
 input_json jsonb not null,result_json jsonb not null,payload_hash text not null check(payload_hash~'^[a-f0-9]{64}$'),
 status text not null default 'draft' check(status in ('draft','approved','rejected','scheduled')),
 reviewed_by uuid references auth.users(id),reviewed_at timestamptz,scheduled_start date,
 unique(agency_id,workspace_id,id),unique(workspace_id,request_key),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 foreign key(agency_id,workspace_id,brand_id) references public.brain_releases(agency_id,workspace_id,id),
 check((status='draft' and reviewed_by is null and reviewed_at is null) or (status<>'draft' and reviewed_by is not null and reviewed_at is not null)),
 check((status='scheduled')=(scheduled_start is not null))
);
alter table public.content_packages enable row level security;
revoke all on public.content_packages from public,anon,authenticated;
grant select on public.content_packages to authenticated;
create policy content_packages_read on public.content_packages for select to authenticated using(private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));
alter table public.content_calendar add column package_id uuid,add column planned_for date,add column cta text,add column cta_reason text,add column source_indexes jsonb,add column day_offset integer;
alter table public.content_calendar add foreign key(agency_id,workspace_id,package_id) references public.content_packages(agency_id,workspace_id,id);
alter table public.content_calendar add constraint content_calendar_package_shape check(package_id is null or (asset_type='mother_source' and mother_content_id is null and id=package_id and day_offset is null) or (asset_type in ('youtube','reel_1','reel_2','reel_3','reel_4','carousel','community_poll','story_sequence','whatsapp','blog_intro','edit_plan','social_caption') and mother_content_id is not distinct from package_id and cta is not null and cta_reason is not null and source_indexes is not null and jsonb_typeof(source_indexes)='array' and ((asset_type='edit_plan' and day_offset is null) or (asset_type<>'edit_plan' and day_offset is not null and day_offset between 0 and 6))));
alter table public.content_calendar add constraint content_calendar_planned_shape check(package_id is null or (planned_for is not null)=(status='scheduled'));
create unique index content_calendar_package_kind on public.content_calendar(package_id,asset_type) where package_id is not null;
alter table public.content_calendar drop constraint content_calendar_status_check;
alter table public.content_calendar add constraint content_calendar_status_check check(status in ('draft','review','approved','rejected','scheduled','published'));
drop policy content_calendar_read on public.content_calendar;
create policy content_calendar_read on public.content_calendar for select to authenticated using(private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));
create function private.content_hash(r public.content_packages) returns text language sql immutable set search_path='' as $$
 select private.stack_hash(jsonb_build_object('v',1,'brandId',r.brand_id,'brandHash',r.brand_hash,'brandVersion',r.brand_version,'input',r.input_json,'result',r.result_json))
$$;
create function private.content_json(r public.content_packages) returns jsonb language sql stable security invoker set search_path='' as $$
 select to_jsonb(r)||jsonb_build_object('calendar',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'asset_type',c.asset_type,'status',c.status,'planned_for',c.planned_for) order by c.asset_type) from public.content_calendar c where c.package_id=r.id and c.workspace_id=r.workspace_id and c.agency_id=r.agency_id and c.asset_type<>'mother_source'),'[]'::jsonb))
$$;
create function private.content_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='DELETE' then raise exception 'content package immutable';end if;
 if (new.id,new.agency_id,new.workspace_id,new.created_at,new.created_by,new.request_key,new.brand_id,new.brand_hash,new.brand_version,new.input_json,new.result_json,new.payload_hash) is distinct from (old.id,old.agency_id,old.workspace_id,old.created_at,old.created_by,old.request_key,old.brand_id,old.brand_hash,old.brand_version,old.input_json,old.result_json,old.payload_hash) then raise exception 'content package immutable';end if;
 if not ((old.status='draft' and new.status in ('approved','rejected') and new.reviewed_by is not null and new.reviewed_at is not null and new.scheduled_start is null) or (old.status='approved' and new.status='scheduled' and new.reviewed_by=old.reviewed_by and new.reviewed_at=old.reviewed_at and new.scheduled_start is not null)) then raise exception 'invalid content transition';end if;
 return new;
end;$$;
create trigger content_package_guard before update or delete on public.content_packages for each row execute function private.content_guard();
-- Check the exact immutable source, active brand and all 12 stored child assets before any transition.
create function private.content_consistent(r public.content_packages,expected_status text) returns boolean language sql stable set search_path='' as $$
 select r.payload_hash=private.content_hash(r) and exists(select 1 from public.brain_releases b where b.id=r.brand_id and b.workspace_id=r.workspace_id and b.agency_id=r.agency_id and b.status='active' and b.content_hash=r.brand_hash and b.version=r.brand_version and b.content_hash=private.brain_hash(b.workspace_id,b.version,b.answers)) and
 (select count(*) from public.content_calendar c where c.package_id=r.id and c.workspace_id=r.workspace_id and c.agency_id=r.agency_id)=13 and
 exists(select 1 from public.content_calendar c where c.id=r.id and c.package_id=r.id and c.workspace_id=r.workspace_id and c.agency_id=r.agency_id and c.asset_type='mother_source' and c.status=expected_status and c.script=r.input_json->>'topic' and c.hook=r.input_json->>'topic' and c.planned_for is null) and
 (select count(*) from jsonb_array_elements(r.result_json->'assets')v join public.content_calendar c on c.package_id=r.id and c.workspace_id=r.workspace_id and c.agency_id=r.agency_id and c.asset_type=v->>'kind' and c.mother_content_id=r.id and c.status=expected_status and c.planned_for is null and c.hook=v->>'hook' and c.script=v->>'script' and c.cta=v->>'cta' and c.cta_reason=v->>'reason' and c.source_indexes=v->'sourceIndexes' and c.day_offset is not distinct from (v->>'dayOffset')::integer)=12
$$;
create function public.list_content_factory(w uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r jsonb;
begin
 select jsonb_build_object('workspaceName',x.name,'role',x.role,
 'brand',(select jsonb_build_object('id',b.id,'version',b.version,'hash',b.content_hash,'audience',b.answers->>'brand_audience','tone',b.answers->>'brand_tone') from public.brain_releases b where b.workspace_id=w and b.agency_id=x.agency_id and b.status='active'),
 'packages',coalesce((select jsonb_agg(private.content_json(p) order by p.created_at desc,p.id) from (select * from public.content_packages where workspace_id=w and agency_id=x.agency_id order by created_at desc,id limit 20)p),'[]'::jsonb)) into r
 from public.list_my_workspaces() x where x.id=w and x.role in ('owner','admin','manager','editor');
 if r is null then perform private.record_workspace_denial(w,'content_read');end if;return r;
end;$$;
create function public.create_content_package(w uuid,x jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());b public.brain_releases;r public.content_packages;v jsonb;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'content_create');return null;end if;
 begin perform private.content_validate(x);exception when others then return jsonb_build_object('outcome','invalid');end;
 -- Serialize per-workspace creation and brain release recheck; exact request retry is idempotent.
 perform 1 from public.workspaces where id=w and agency_id=a for update;
 select * into r from public.content_packages where workspace_id=w and agency_id=a and request_key=(x->>'requestKey')::uuid;
 if found then if r.input_json=x then return jsonb_build_object('outcome','ok','package',private.content_json(r));else return jsonb_build_object('outcome','conflict');end if;end if;
 select * into b from public.brain_releases where workspace_id=w and agency_id=a and id=(x->>'brandId')::uuid for share;
 if not found then return jsonb_build_object('outcome','conflict');end if;
 if b.status<>'active' or b.content_hash is distinct from x->>'brandHash' or b.content_hash is distinct from private.brain_hash(w,b.version,b.answers) then return jsonb_build_object('outcome','conflict');end if;
 r.brand_id=b.id;r.brand_hash=b.content_hash;r.brand_version=b.version;r.input_json=x;
 begin r.result_json=private.content_plan(x,b.answers);exception when others then return jsonb_build_object('outcome','invalid');end;
 r.payload_hash=private.content_hash(r);
 insert into public.content_packages(agency_id,workspace_id,created_by,request_key,brand_id,brand_hash,brand_version,input_json,result_json,payload_hash) values(a,w,actor,(x->>'requestKey')::uuid,r.brand_id,r.brand_hash,r.brand_version,r.input_json,r.result_json,r.payload_hash) returning * into r;
 insert into public.content_calendar(id,agency_id,workspace_id,package_id,asset_type,script,hook) values(r.id,a,w,r.id,'mother_source',x->>'topic',x->>'topic');
 for v in select value from jsonb_array_elements(r.result_json->'assets') loop
 insert into public.content_calendar(agency_id,workspace_id,package_id,mother_content_id,asset_type,script,hook,cta,cta_reason,source_indexes,day_offset) values(a,w,r.id,r.id,v->>'kind',v->>'script',v->>'hook',v->>'cta',v->>'reason',v->'sourceIndexes',(v->>'dayOffset')::integer);end loop;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'content_package_created',r.id,jsonb_build_object('payload_hash',r.payload_hash,'brand_hash',r.brand_hash,'draft_count',12));
 return jsonb_build_object('outcome','ok','package',private.content_json(r));
end;$$;
create function public.review_content_package(w uuid,package_id_arg uuid,expected_hash text,decision text,checked boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r public.content_packages;new_status text;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role in ('owner','admin','manager') for share;
 if not found then perform private.record_workspace_denial(w,'content_review');return null;end if;
 if checked is distinct from true or decision is null or decision not in ('approve','reject') then return jsonb_build_object('outcome','invalid');end if;
 select * into r from public.content_packages where id=package_id_arg and workspace_id=w and agency_id=a for update;
 if not found then return null;end if;
 if r.status<>'draft' or r.payload_hash is distinct from expected_hash then return jsonb_build_object('outcome','conflict');end if;
 -- Lock the active voice release before checking it, so publication of a new release cannot race the review.
 perform 1 from public.brain_releases where id=r.brand_id and workspace_id=w and agency_id=a for share;
 if not private.content_consistent(r,'draft') then return jsonb_build_object('outcome','conflict');end if;
 if decision='approve' and jsonb_array_length(r.result_json->'gaps')<>0 then return jsonb_build_object('outcome','blocked');end if;
 new_status=case decision when 'approve' then 'approved' else 'rejected' end;
 update public.content_packages set status=new_status,reviewed_by=actor,reviewed_at=now() where id=r.id returning * into r;
 update public.content_calendar set status=new_status where package_id=r.id and workspace_id=w and agency_id=a;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'content_package_'||new_status,r.id,jsonb_build_object('payload_hash',r.payload_hash,'human_checked',true));
 return jsonb_build_object('outcome','ok','package',private.content_json(r));
end;$$;
create function public.schedule_content_package(w uuid,package_id_arg uuid,expected_hash text,start_date date) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r public.content_packages;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role in ('owner','admin','manager') for share;
 if not found then perform private.record_workspace_denial(w,'content_schedule');return null;end if;
 if start_date is null or start_date<current_date or start_date>current_date+365 then return jsonb_build_object('outcome','invalid');end if;
 select * into r from public.content_packages where id=package_id_arg and workspace_id=w and agency_id=a for update;
 if not found then return null;end if;
 if r.status<>'approved' or r.reviewed_by is null or r.payload_hash is distinct from expected_hash then return jsonb_build_object('outcome','blocked');end if;
 perform 1 from public.brain_releases where id=r.brand_id and workspace_id=w and agency_id=a for share;
 if not private.content_consistent(r,'approved') then return jsonb_build_object('outcome','conflict');end if;
 update public.content_packages set status='scheduled',scheduled_start=start_date where id=r.id returning * into r;
 update public.content_calendar set planned_for=start_date+day_offset,status='scheduled' where package_id=r.id and workspace_id=w and agency_id=a and day_offset is not null;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'content_calendar_planned',r.id,jsonb_build_object('payload_hash',r.payload_hash,'start',start_date,'outbound',false));
 return jsonb_build_object('outcome','ok','package',private.content_json(r));
end;$$;
revoke all on function private.content_norm(text),private.content_banned(jsonb),private.content_has_banned(text,jsonb),private.content_private(text),private.content_validate(jsonb),private.content_asset(text,text,text,text,text,integer[],integer),private.content_plan(jsonb,jsonb),private.content_hash(public.content_packages),private.content_json(public.content_packages),private.content_guard(),private.content_consistent(public.content_packages,text) from public,anon,authenticated;
grant execute on function private.content_json(public.content_packages) to authenticated;
revoke all on function public.list_content_factory(uuid),public.create_content_package(uuid,jsonb),public.review_content_package(uuid,uuid,text,text,boolean),public.schedule_content_package(uuid,uuid,text,date) from public,anon,authenticated;
grant execute on function public.list_content_factory(uuid),public.create_content_package(uuid,jsonb),public.review_content_package(uuid,uuid,text,text,boolean),public.schedule_content_package(uuid,uuid,text,date) to authenticated;
commit;
