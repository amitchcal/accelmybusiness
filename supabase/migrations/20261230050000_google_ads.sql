begin;
alter table private.workspace_access_denials drop constraint workspace_access_denials_operation_check;
alter table private.workspace_access_denials add constraint workspace_access_denials_operation_check check(operation in
 ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','stack_review','landing_review','micro_review','compliance_review'));
create or replace function private.record_workspace_denial(w uuid, op text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if (select auth.uid()) is null or w is null or op not in ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','stack_review','landing_review','micro_review','compliance_review') then raise exception 'invalid audit request';end if;
 if exists (select 1 from public.workspace_members m where m.workspace_id=w and m.user_id=(select auth.uid())
 and (op in ('read','economics_read') or (op='rename' and m.role in ('owner','admin'))
 or (op='economics_save' and m.role in ('owner','admin','manager'))
 or (op in ('approval_read','approval_submit','brain_read','brain_submit','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export') and m.role in ('owner','admin','manager','editor'))
 or (op in ('approval_review','approval_simulate','stack_review','landing_review','micro_review','compliance_review') and m.role in ('owner','admin','manager'))
 or (op='brain_review' and m.role='owner'))) then return;end if;
 insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation) values((select auth.uid()),w,op);
end;$$;





create function private.google_negative_catalog() returns table(category text,term text) language sql immutable set search_path='' as $$ values
('jobs','job'),
('jobs','jobs'),
('jobs','career'),
('jobs','careers'),
('jobs','vacancy'),
('jobs','vacancies'),
('jobs','internship'),
('jobs','internships'),
('jobs','salary'),
('jobs','resume'),
('jobs','naukri'),
('jobs','sarkari naukri'),
('jobs','walk in interview'),
('jobs','freshers'),
('free','free'),
('free','free download'),
('free','crack'),
('free','torrent'),
('free','pirated'),
('free','free pdf'),
('free','muft'),
('learning','tutorial'),
('learning','how to'),
('learning','course'),
('learning','courses'),
('learning','training'),
('learning','certification'),
('learning','exam'),
('learning','syllabus'),
('learning','notes'),
('learning','what is'),
('support','login'),
('support','sign in'),
('support','customer care number'),
('support','support number'),
('support','complaint'),
('support','helpline'),
('support','refund status')
$$;
create function private.google_validate(x jsonb) returns void language plpgsql immutable set search_path='' as $$
declare v jsonb;t text;
begin
 if jsonb_typeof(x) is distinct from 'object' or (select count(*) from jsonb_object_keys(x))<>6 or not(x ?& array['campaignCode','landingUrl','seeds','negativeCategories','customNegatives','privacyReviewed']) or x->'privacyReviewed' is distinct from 'true'::jsonb then raise exception 'invalid Google Ads input';end if;
 if jsonb_typeof(x->'campaignCode') is distinct from 'string' or x->>'campaignCode' !~ '^[A-Za-z][A-Za-z0-9_-]{0,39}$' or x->>'campaignCode' ~ '[0-9]{10,}' then raise exception 'invalid campaign code';end if;
 if jsonb_typeof(x->'landingUrl') is distinct from 'string' or char_length(x->>'landingUrl')>2048 or x->>'landingUrl' !~ '^https://([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?[.])+[A-Za-z]{2,63}(/[A-Za-z0-9/_~.-]*)?$' or x->>'landingUrl' ~ '[0-9]{10,}' then raise exception 'invalid landing URL';end if;
 if jsonb_typeof(x->'seeds') is distinct from 'array' or jsonb_array_length(x->'seeds') not between 1 and 80 or jsonb_typeof(x->'customNegatives') is distinct from 'array' or jsonb_array_length(x->'customNegatives')>40 or jsonb_typeof(x->'negativeCategories') is distinct from 'array' or jsonb_array_length(x->'negativeCategories')>4 then raise exception 'invalid keyword lists';end if;
 for v in select value from jsonb_array_elements((x->'seeds')||(x->'customNegatives')) loop
 if jsonb_typeof(v) is distinct from 'string' then raise exception 'invalid keyword';end if;
 t=v#>>'{}';if char_length(t) not between 2 and 80 or t !~ '^[A-Za-z][A-Za-z0-9 -]*[A-Za-z0-9]$' or t ~ '[0-9]{10,}' or t ~* '\m[A-Z]{5}[0-9]{4}[A-Z]\M' or t ~* '\m[A-Z]{4}0[A-Z0-9]{6}\M' or t ~ '([0-9] *-? *){10,}' or cardinality(regexp_split_to_array(t,' +'))>10 then raise exception 'invalid keyword';end if;
 end loop;
 if exists(select 1 from jsonb_array_elements(x->'negativeCategories') c where jsonb_typeof(c) is distinct from 'string' or c#>>'{}' not in ('jobs','free','learning','support')) or (select count(distinct value) from jsonb_array_elements(x->'negativeCategories'))<>jsonb_array_length(x->'negativeCategories') then raise exception 'invalid negative categories';end if;
end;$$;
create function private.google_norm(t text) returns text language sql immutable set search_path='' as $$ select lower(btrim(regexp_replace(t,'[ -]+',' ','g'))) $$;
create function private.google_rsa(theme text) returns jsonb language plpgsql immutable set search_path='' as $$
declare stem text:=case when char_length(theme)<=20 then initcap(theme) else 'Service Options' end;h text[];d text[];
begin
 select array_agg(v order by first_pos) into h from (select v,min(pos) first_pos from unnest(array['Explore '||stem,'Discuss '||stem,'Review '||stem,'Ask for Details','Request Information','Compare Available Options','Discuss Project Scope','Explore Service Details','Ask About Pricing','Plan the Next Step','View Service Inclusions','Review Delivery Approach','Discuss Requirements','Explore an Initial Demo','Ask About Availability','Contact the Service Team','View Available Services','Explore Next Steps','See Service Options']) with ordinality u(v,pos) group by v order by min(pos) limit 15)q;
 d:=array['Explore '||lower(stem)||' and review the scope, inclusions and next steps.','Discuss the requirements and request information about the available service options.','Review the proposed delivery approach, costs and applicable terms before deciding.','Request a discussion about the service and confirm the details directly with the team.'];
 if cardinality(h)<>15 or cardinality(d)<>4 or (select count(distinct v) from unnest(h)v)<>15 or (select count(distinct v) from unnest(d)v)<>4 or exists(select 1 from unnest(h)v where char_length(v)>30) or exists(select 1 from unnest(d)v where char_length(v)>90) then raise exception 'invalid generated RSA';end if;
 return jsonb_build_object('headlines',to_jsonb(h),'descriptions',to_jsonb(d),'callouts',jsonb_build_array('Review Service Scope','Discuss Requirements','Ask About Pricing'),'sitelinkSuggestions',jsonb_build_array(jsonb_build_object('text','Service Details','url',null),jsonb_build_object('text','Pricing Information','url',null),jsonb_build_object('text','Contact the Team','url',null)),'assetStatus','verification_required');
end;$$;
create function private.google_plan(x jsonb) returns jsonb language plpgsql immutable set search_path='' as $$
declare negatives jsonb;terms jsonb;groups jsonb;held jsonb;prefix text:=x->>'campaignCode';suffix text:='utm_source=google&utm_medium=cpc&utm_campaign={campaignid}&utm_content={creative}&utm_term={keyword}&adgroupid={adgroupid}&matchtype={matchtype}&device={device}&network={network}';
begin
 perform private.google_validate(x);
 select coalesce(jsonb_agg(jsonb_build_object('term',term,'categories',categories,'matchType','Negative phrase') order by term),'[]'::jsonb) into negatives from (
 select term,jsonb_agg(distinct category order by category) categories from (
 select category,term from private.google_negative_catalog() where category in (select jsonb_array_elements_text(x->'negativeCategories'))
 union all select 'custom',private.google_norm(v) from jsonb_array_elements_text(x->'customNegatives')v
 )n group by term)q;
 with seeds as (select distinct private.google_norm(v) term from jsonb_array_elements_text(x->'seeds') v),
 normalized as (select term,private.google_norm(regexp_replace(term,'\m(buy|purchase|pricing|price|cost|quote|demo|quotation|near me|best|hire|book|request|compare)\M',' ','g')) theme from seeds),
 classified as (select n.term,n.theme,
 (select a->>'term' from jsonb_array_elements(negatives)a where position(' '||(a->>'term')||' ' in ' '||n.term||' ')>0 order by char_length(a->>'term') desc,a->>'term' limit 1) negative,
 exists(select 1 from private.compliance_rules() r where n.term~*r.pattern) policy_signal
 from normalized n),
 result as (select term,theme,negative,case when negative is not null then 'negative_conflict' when policy_signal or term~'\m(you|your|yours|yourself)\M' then 'policy_review'
 when term~'\m(what is|how to|tutorial|definition|meaning|jobs?|career|free|login|support number|customer care)\M' then 'research_or_support'
 when theme='' or term!~'\m(buy|purchase|pricing|price|cost|quote|demo|quotation|hire|book|request|compare|service|services|software|provider|providers|agency|agencies|consultant|consultants|consulting|solution|solutions|supplier|suppliers|vendor|vendors|outsourcing|company|companies)\M' then 'intent_unverified'
 else 'eligible' end state from classified)
 select coalesce(jsonb_agg(jsonb_build_object('term',term,'theme',theme,'state',state,'negative',negative) order by term),'[]'::jsonb) into terms from result;
 select coalesce(jsonb_agg(jsonb_build_object('theme',theme,'name',prefix||'_Search_'||lpad(seq::text,2,'0'),'keywords',keywords,'rsa',private.google_rsa(theme),
 'pmax',jsonb_build_object('name',prefix||'_PMax_'||lpad(seq::text,2,'0'),'searchThemes',search_themes,'headlines',private.google_rsa(theme)->'headlines','longHeadlines',jsonb_build_array((private.google_rsa(theme)->'descriptions')->>0,(private.google_rsa(theme)->'descriptions')->>2),'descriptions',private.google_rsa(theme)->'descriptions','requiredAssets',jsonb_build_array('Verified business name and logo','Original square and landscape images','Original portrait image and video','Destination and conversion-goal verification'),'ready',false)) order by seq),'[]'::jsonb) into groups from (
 select theme,row_number() over(order by theme) seq,jsonb_agg(jsonb_build_object('term',term,'matchTypes',jsonb_build_array('Phrase','Exact')) order by term) keywords,
 to_jsonb((array_agg(term order by term))[1:50]) search_themes
 from jsonb_to_recordset(terms) as t(term text,theme text,state text,negative text) where state='eligible' group by theme)g;
 select coalesce(jsonb_agg(a order by a->>'term'),'[]'::jsonb) into held from jsonb_array_elements(terms)a where a->>'state'<>'eligible';
 return jsonb_build_object('campaign',prefix||'_Search','pmaxCampaign',prefix||'_PMax','landingUrl',x->>'landingUrl','suffix',suffix,'negativeKeywords',negatives,'terms',terms,'groups',groups,'held',held,'uniqueTerms',jsonb_array_length(terms),'duplicatesRemoved',jsonb_array_length(x->'seeds')-jsonb_array_length(terms),'launchAllowed',false);
end;$$;
create table public.google_ads_plans(
 id uuid primary key default gen_random_uuid(),agency_id uuid not null,workspace_id uuid not null,
 created_at timestamptz not null default now(),created_by uuid not null references auth.users(id),
 input_json jsonb not null,result_json jsonb not null,template_version integer not null default 1 check(template_version=1),payload_hash text not null check(payload_hash~'^[a-f0-9]{64}$'),
 unique(agency_id,workspace_id,id),foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id)
);
alter table public.google_ads_plans enable row level security;
revoke all on public.google_ads_plans from public,anon,authenticated;
grant select on public.google_ads_plans to authenticated;
create policy google_ads_read on public.google_ads_plans for select to authenticated using(private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));
create index google_ads_workspace_idx on public.google_ads_plans(workspace_id,created_at desc);
create trigger google_plan_immutable before update or delete on public.google_ads_plans for each row execute function private.guard_landing_snapshot();
create function private.google_hash(r public.google_ads_plans) returns text language sql immutable set search_path='' as $$
 select private.stack_hash(jsonb_build_object('v',r.template_version,'input',r.input_json,'result',r.result_json))
$$;
create function private.google_json(r public.google_ads_plans) returns jsonb language sql stable set search_path='' as $$ select to_jsonb(r)-'agency_id'-'workspace_id' $$;
create function private.google_approval_payload(r public.google_ads_plans) returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_object('targetRef','google:'||r.id::text,'before','No external campaign authorized. Simulation only.','after','Review exact Google Ads plan SHA-256 '||r.payload_hash||'. Search campaign: '||(r.result_json->>'campaign')||'; ad groups: '||jsonb_array_length(r.result_json->'groups')||'; held keywords: '||jsonb_array_length(r.result_json->'held')||'. Inspect all keyword matches, negatives, copy, destination, PMax assets, actual compliance and account configuration. Paused draft export only; no live publication or spend.')
$$;
create function public.list_google_ads_studio(w uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r jsonb;
begin
 select jsonb_build_object('workspaceName',x.name,'role',x.role,'plans',coalesce((select jsonb_agg(private.google_json(p) order by p.created_at desc,p.id) from (select * from public.google_ads_plans where workspace_id=w and agency_id=x.agency_id order by created_at desc,id limit 30)p),'[]'::jsonb)) into r from public.list_my_workspaces() x where x.id=w and x.role in ('owner','admin','manager','editor');
 if r is null then perform private.record_workspace_denial(w,'google_read');end if;return r;
end;$$;
create function public.create_google_ads_plan(w uuid,x jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r public.google_ads_plans;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'google_create');return null;end if;
 perform private.google_validate(x);
 r.template_version=1;r.input_json=x;r.result_json=private.google_plan(x);r.payload_hash=private.google_hash(r);
 insert into public.google_ads_plans(agency_id,workspace_id,created_by,input_json,result_json,payload_hash) values(a,w,actor,x,r.result_json,r.payload_hash) returning * into r;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'google_plan_created',r.id,jsonb_build_object('payload_hash',r.payload_hash,'launch_allowed',false));
 return jsonb_build_object('outcome','ok','plan',private.google_json(r));
end;$$;
create function public.submit_google_ads_plan(w uuid,plan_id uuid,expected_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r public.google_ads_plans;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'google_submit');return null;end if;
 select * into r from public.google_ads_plans where id=plan_id and workspace_id=w and agency_id=a;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'google_submit',plan_id);return null;end if;
 if r.payload_hash is distinct from expected_hash or r.payload_hash is distinct from private.google_hash(r) or r.result_json is distinct from private.google_plan(r.input_json) then return jsonb_build_object('outcome','conflict');end if;
 if jsonb_array_length(r.result_json->'groups')=0 then return jsonb_build_object('outcome','blocked');end if;
 return public.submit_workspace_approval(w,r.id,true,'publish_ad',private.google_approval_payload(r));
end;$$;
create function public.export_google_ads_plan(w uuid,plan_id uuid,expected_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r public.google_ads_plans;q public.approval_queue;valid boolean;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'google_export');return null;end if;
 select * into r from public.google_ads_plans where id=plan_id and workspace_id=w and agency_id=a;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'google_export',plan_id);return null;end if;
 select * into q from public.approval_queue where workspace_id=w and agency_id=a and request_key=r.id;
 valid:=coalesce(r.payload_hash=expected_hash and r.payload_hash=private.google_hash(r) and r.result_json=private.google_plan(r.input_json) and jsonb_array_length(r.result_json->'groups')>0 and q.action_type='publish_ad' and q.status in ('approved','simulated') and q.reviewed_by is not null and q.payload_json=private.google_approval_payload(r) and q.diff_preview=private.approval_preview(q.action_type,q.payload_json) and q.payload_hash=private.approval_hash(q.action_type,q.payload_json,q.diff_preview),false);
 if not valid then return jsonb_build_object('outcome','blocked','launchAllowed',false);end if;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'google_draft_export_authorized',r.id,jsonb_build_object('payload_hash',r.payload_hash,'approval_id',q.id,'launch_allowed',false));
 return jsonb_build_object('outcome','ok','plan',private.google_json(r),'approvalId',q.id,'humanApprovalRecorded',true,'complianceVerified',false,'launchAllowed',false);
end;$$;
revoke all on function private.google_negative_catalog(),private.google_validate(jsonb),private.google_norm(text),private.google_rsa(text),private.google_plan(jsonb),private.google_hash(public.google_ads_plans),private.google_json(public.google_ads_plans),private.google_approval_payload(public.google_ads_plans) from public,anon,authenticated;
grant execute on function private.google_json(public.google_ads_plans) to authenticated;
revoke all on function public.list_google_ads_studio(uuid),public.create_google_ads_plan(uuid,jsonb),public.submit_google_ads_plan(uuid,uuid,text),public.export_google_ads_plan(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.list_google_ads_studio(uuid),public.create_google_ads_plan(uuid,jsonb),public.submit_google_ads_plan(uuid,uuid,text),public.export_google_ads_plan(uuid,uuid,text) to authenticated;
commit;
