begin;
alter table private.workspace_access_denials drop constraint workspace_access_denials_operation_check;
alter table private.workspace_access_denials add constraint workspace_access_denials_operation_check check(operation in
 ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','stack_review','landing_review','micro_review','compliance_review'));
create or replace function private.record_workspace_denial(w uuid, op text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if (select auth.uid()) is null or w is null or op not in ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','stack_review','landing_review','micro_review','compliance_review') then raise exception 'invalid audit request';end if;
 if exists (select 1 from public.workspace_members m where m.workspace_id=w and m.user_id=(select auth.uid())
 and (op in ('read','economics_read') or (op='rename' and m.role in ('owner','admin'))
 or (op='economics_save' and m.role in ('owner','admin','manager'))
 or (op in ('approval_read','approval_submit','brain_read','brain_submit','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate') and m.role in ('owner','admin','manager','editor'))
 or (op in ('approval_review','approval_simulate','stack_review','landing_review','micro_review','compliance_review') and m.role in ('owner','admin','manager'))
 or (op='brain_review' and m.role='owner'))) then return;end if;
 insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation) values((select auth.uid()),w,op);
end;$$;




create function private.meta_concepts() returns table(key text,label text,visual text,sequence text,evidence text,headline text,"primaryText" text,ordinal integer)
language sql immutable set search_path='' as $$ values
('testimonial','Customer voice','Interview a real, consenting customer about a specific experience. Show the speaker with a clean quote card and context.','Problem context → authentic experience → documented quote → invitation','Written permission, original recording and substantiation; no invented quote.','Customer perspectives','Explore the service and review verified customer feedback when available.',1),
('founder','Founder explanation','Founder speaks direct to camera; explain why the offering exists, how it works, and limitations.','Origin story → approach → scope → invitation','Real founder, identity and accurate explanation.','Meet the team','Meet the people behind the service and review how it works.',2),
('demo','Product demonstration','Film the actual product or delivery process with close-ups and understandable steps; no simulated result presented as real.','Starting point → live walkthrough → what is included → invitation','Real demo footage and accurate scope.','See the process','Explore a demonstration of the service and the steps involved.',3),
('problem','Problem education','Show a fictional, generic workflow scenario with diagrams. Explain the problem category without asserting a personal attribute.','Common workflow challenge → explanation → possible approach → invitation','Clearly labeled illustrative scenario; no targeting sensitive traits.','Explore the approach','Learn about common workflow challenges and explore the available approach.',4),
('proof','Evidence walkthrough','Present a real documented artefact or case result with methodology, period, context and limitations; use a neutral placeholder until verified.','Evidence question → method → documented artefact → limitations','Source evidence, permissions, context and claim review; no fabricated metrics.','Review the evidence','Explore the evidence behind the service when documented results are available.',5),
('offer','Offer breakdown','Use a clean visual of deliverables, scope and visible terms. Explain the selected tier and next step without false scarcity.','What is included → delivery scope → terms → invitation','Approved final total, tax, terms, refund and availability.','Explore the offer','Review the service details, inclusions and applicable terms.',6)
$$;
create function private.meta_validate(x jsonb) returns void language plpgsql immutable set search_path='' as $$
declare k text;
begin
 if jsonb_typeof(x) is distinct from 'object' or (select count(*) from jsonb_object_keys(x))<>10 or not(x ?& array['offerId','offerHash','economicsId','tier','structure','event','dailyBudgetPaise','campaignCode','draftCopy','privacyReviewed']) or x->'privacyReviewed' is distinct from 'true'::jsonb then raise exception 'invalid meta input';end if;
 foreach k in array array['offerId','economicsId'] loop
 if jsonb_typeof(x->k) is distinct from 'string' or x->>k !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then raise exception 'invalid source';end if;end loop;
 if jsonb_typeof(x->'offerHash') is distinct from 'string' or x->>'offerHash' !~ '^[a-f0-9]{64}$' or coalesce(x->>'tier','') not in ('entry','good','better','best') or coalesce(x->>'structure','') not in ('two_campaigns','three_ad_sets') or coalesce(x->>'event','') not in ('lead','purchase') then raise exception 'invalid choices';end if;
 perform private.stack_integer(x->'dailyBudgetPaise',500,5000000000);
 if jsonb_typeof(x->'campaignCode') is distinct from 'string' or x->>'campaignCode' !~ '^[A-Za-z][A-Za-z0-9_-]{0,39}$' or x->>'campaignCode' ~ '[0-9]{10,}' then raise exception 'invalid campaign code';end if;
 perform private.stack_text(x->'draftCopy',2000);
end;$$;
create function private.meta_plan(x jsonb,offer jsonb,economics jsonb) returns jsonb language plpgsql immutable set search_path='' as $$
declare n bigint:=(x->>'dailyBudgetPaise')::bigint;cold bigint;warm bigint;ceiling bigint;prefix text:=x->>'campaignCode';sets jsonb;campaigns jsonb;concepts jsonb;signals jsonb;scope text;price bigint;descriptor text;
begin
 perform private.meta_validate(x);
 ceiling:=case when x->>'event'='lead' then (economics->>'maxLeadCost')::bigint else (economics->>'maxNetMediaCpa')::bigint end;
 if x->>'tier'='entry' then scope:=offer->>'entryOffer';price:=(offer->>'entryPricePaise')::bigint;else
 scope:=offer->'tiers'->(case x->>'tier' when 'good' then 0 when 'better' then 1 else 2 end)->>'scope';
 price:=(offer->'tiers'->(case x->>'tier' when 'good' then 0 when 'better' then 1 else 2 end)->>'pricePaise')::bigint;end if;
 warm:=case when x->>'structure'='three_ad_sets' then n/5 else 0 end;cold:=n-warm;
 descriptor:=case when lower(btrim(offer->>'container')) in ('workshop','course','software','consulting','training','coaching','service','product','programme','program') then lower(btrim(offer->>'container')) else 'service' end;
 select jsonb_agg((to_jsonb(c)-'ordinal')||jsonb_build_object('primaryText',replace(c."primaryText",'service',descriptor)) order by ordinal) into concepts from private.meta_concepts() c;
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'title',r.title) order by r.id),'[]'::jsonb) into signals from private.compliance_rules() r where x->>'draftCopy' ~* r.pattern;
 if x->>'draftCopy' ~* '\m(you|your|yours|yourself)\M' then signals:=signals||jsonb_build_array(jsonb_build_object('id','second_person','title','Second-person phrasing removed conservatively'));end if;
 -- Names and ad placement are deterministic; cold testing and winners are mutually exclusive phases.
 sets:=jsonb_build_array(
 jsonb_build_object('key','testing','name',prefix||'_Testing_Cold','campaign',prefix||case when x->>'structure'='two_campaigns' then '_Testing_ABO' else '_Consolidated_ABO' end,'budgetPaise',cold,'phase','test','include',jsonb_build_array('broad eligible cold audience'),'exclude',jsonb_build_array('buyers_180d','leads_30d','engaged_30d'),'adKeys',jsonb_build_array('testimonial','founder','demo','problem','proof','offer')),
 jsonb_build_object('key','winners','name',prefix||'_Winners_Cold','campaign',prefix||case when x->>'structure'='two_campaigns' then '_Scaling_CBO' else '_Consolidated_ABO' end,'budgetPaise',cold,'phase','scale_only','include',jsonb_build_array('broad eligible cold audience'),'exclude',jsonb_build_array('buyers_180d','leads_30d','engaged_30d'),'adKeys',jsonb_build_array('approved_winners_only')));
 if warm>0 then sets:=sets||jsonb_build_array(jsonb_build_object('key','retargeting','name',prefix||'_Retargeting_Warm','campaign',prefix||'_Consolidated_ABO','budgetPaise',warm,'phase','both','include',jsonb_build_array('leads_30d','engaged_30d'),'exclude',jsonb_build_array('buyers_180d'),'adKeys',jsonb_build_array('proof','offer')));end if;
 select jsonb_agg(s.value||jsonb_build_object('ads',(select jsonb_agg(jsonb_build_object('name',s.value->>'name'||'_'||k.value,'conceptKey',k.value) order by k.ordinality) from jsonb_array_elements_text(s.value->'adKeys') with ordinality k(value,ordinality))) order by s.ordinality) into sets from jsonb_array_elements(sets) with ordinality s(value,ordinality);
 campaigns:=case when x->>'structure'='two_campaigns' then jsonb_build_array(jsonb_build_object('name',prefix||'_Testing_ABO','budgetMode','ABO','phase','test'),jsonb_build_object('name',prefix||'_Scaling_CBO','budgetMode','CBO','phase','scale_only')) else jsonb_build_array(jsonb_build_object('name',prefix||'_Consolidated_ABO','budgetMode','ABO','phase','both')) end;
 return jsonb_build_object('scope',scope,'tierPricePaise',price,'outcome',offer->>'specificOutcome','deliveryScope',offer->>'deliveryScope','macPaise',(economics->>'mac')::bigint,'eventCeilingPaise',ceiling,
 'dailyBudgetPaise',n,'coldBudgetPaise',cold,'warmBudgetPaise',warm,'campaigns',campaigns,'adSets',sets,'concepts',concepts,'copySignals',signals,
 'weeklyColdEventsAtCeiling',case when ceiling>0 then (cold*7)/ceiling else null end,'weeklyWarmEventsAtCeiling',case when ceiling>0 and warm>0 then (warm*7)/ceiling else null end,
 'requiredDailyNetPaise',case when ceiling>0 then (ceiling*50+6)/7 else null end,
 'utm','utm_source={{site_source_name}}&utm_medium=paid_social&utm_campaign={{campaign.id}}&utm_content={{ad.id}}&utm_term={{adset.id}}&placement={{placement}}',
 'safeZones',jsonb_build_array(jsonb_build_object('ratio','9:16','width',1080,'height',1920,'top',269,'bottom',672,'left',65,'right',65,'basis','Reels reference; verify placement preview'),jsonb_build_object('ratio','4:5','width',1080,'height',1350,'top',68,'bottom',68,'left',54,'right',54,'basis','Internal 5% inset; verify placement preview')),
 'launchAllowed',false);
end;$$;
create table public.meta_campaign_plans(
 id uuid primary key default gen_random_uuid(),agency_id uuid not null,workspace_id uuid not null,
 created_at timestamptz not null default now(),created_by uuid not null references auth.users(id),
 offer_id uuid not null,offer_hash text not null,economics_id uuid not null,economics_hash text not null,
 input_json jsonb not null,result_json jsonb not null,template_version integer not null default 1 check(template_version=1),payload_hash text not null check(payload_hash~'^[a-f0-9]{64}$'),
 unique(agency_id,workspace_id,id),foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 foreign key(agency_id,workspace_id,offer_id) references public.stack_offer_versions(agency_id,workspace_id,id),foreign key(agency_id,workspace_id,economics_id) references public.unit_economics(agency_id,workspace_id,id)
);
alter table public.meta_campaign_plans enable row level security;
revoke all on public.meta_campaign_plans from public,anon,authenticated;
grant select on public.meta_campaign_plans to authenticated;
create policy meta_read on public.meta_campaign_plans for select to authenticated using(private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));
create index meta_workspace_idx on public.meta_campaign_plans(workspace_id,created_at desc);
create trigger meta_plan_immutable before update or delete on public.meta_campaign_plans for each row execute function private.guard_landing_snapshot();
create function private.meta_hash(r public.meta_campaign_plans) returns text language sql immutable set search_path='' as $$
 select private.stack_hash(jsonb_build_object('v',r.template_version,'offer_id',r.offer_id,'offer_hash',r.offer_hash,'economics_id',r.economics_id,'economics_hash',r.economics_hash,'input',r.input_json,'result',r.result_json))
$$;
create function private.meta_json(r public.meta_campaign_plans) returns jsonb language sql stable set search_path='' as $$select to_jsonb(r)-'agency_id'-'workspace_id'$$;
create function private.meta_approval_payload(r public.meta_campaign_plans) returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_object('targetRef','meta:'||r.id::text,'before','No external campaign authorized. Simulation only.','after','Review exact Meta plan SHA-256 '||r.payload_hash||'. Structure: '||(r.input_json->>'structure')||'; daily net media paise (phase total): '||(r.input_json->>'dailyBudgetPaise')||'; event: '||(r.input_json->>'event')||'; campaign code: '||(r.input_json->>'campaignCode')||'; separately inspect all creative evidence, compliance, account settings and audience exclusions. No actual publication or spend.')
$$;
create function public.list_meta_studio(w uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r jsonb;
begin
 select jsonb_build_object('workspaceName',x.name,'role',x.role,
 'offers',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'hash',o.payload_hash,'name',o.input_json->>'container','goal',o.input_json->>'specificOutcome') order by o.created_at desc,o.id) from (select * from public.stack_offer_versions where workspace_id=w and agency_id=x.agency_id and status='approved' order by created_at desc,id limit 30)o),'[]'::jsonb),
 'economics',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'name',e.input_json->>'campaignName','mac',e.result_json->'mac','maxLeadCost',e.result_json->'maxLeadCost','maxNetMediaCpa',e.result_json->'maxNetMediaCpa','aov',e.input_json->'aov') order by e.created_at desc,e.id) from (select * from public.unit_economics where workspace_id=w and agency_id=x.agency_id and result_json is not null order by created_at desc,id limit 30)e),'[]'::jsonb),
 'plans',coalesce((select jsonb_agg(private.meta_json(p) order by p.created_at desc,p.id) from (select * from public.meta_campaign_plans where workspace_id=w and agency_id=x.agency_id order by created_at desc,id limit 30)p),'[]'::jsonb)) into r
 from public.list_my_workspaces() x where x.id=w and x.role in ('owner','admin','manager','editor');
 if r is null then perform private.record_workspace_denial(w,'meta_read');end if;return r;
end;$$;
create function public.create_meta_plan(w uuid,x jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());o public.stack_offer_versions;e public.unit_economics;r public.meta_campaign_plans;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'meta_create');return null;end if;
 perform private.meta_validate(x);
 select * into o from public.stack_offer_versions where id=(x->>'offerId')::uuid and workspace_id=w and agency_id=a;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'meta_create',(x->>'offerId')::uuid);return null;end if;
 select * into e from public.unit_economics where id=(x->>'economicsId')::uuid and workspace_id=w and agency_id=a and result_json is not null;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'meta_create',(x->>'economicsId')::uuid);return null;end if;
 if o.status<>'approved' or o.payload_hash is distinct from x->>'offerHash' or o.payload_hash is distinct from private.stack_hash(o.input_json) or e.result_json is distinct from private.calculate_economics_v1(e.input_json) then return jsonb_build_object('outcome','conflict');end if;
 r.template_version=1;r.offer_id=o.id;r.offer_hash=o.payload_hash;r.economics_id=e.id;r.economics_hash=private.stack_hash(jsonb_build_object('input',e.input_json,'result',e.result_json));r.input_json=x;
 r.result_json=private.meta_plan(x,o.input_json,e.result_json)||jsonb_build_object('economicsAovPaise',e.input_json->'aov','offerUnprofitable',e.result_json->'offerUnprofitable');
 r.payload_hash=private.meta_hash(r);
 insert into public.meta_campaign_plans(agency_id,workspace_id,created_by,offer_id,offer_hash,economics_id,economics_hash,input_json,result_json,payload_hash)
 values(a,w,actor,r.offer_id,r.offer_hash,r.economics_id,r.economics_hash,x,r.result_json,r.payload_hash) returning * into r;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'meta_plan_created',r.id,jsonb_build_object('payload_hash',r.payload_hash,'launch_allowed',false));
 return jsonb_build_object('outcome','ok','plan',private.meta_json(r));
end;$$;
create function public.submit_meta_plan(w uuid,plan_id uuid,expected_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r public.meta_campaign_plans;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'meta_submit');return null;end if;
 select * into r from public.meta_campaign_plans where id=plan_id and workspace_id=w and agency_id=a;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'meta_submit',plan_id);return null;end if;
 if r.payload_hash is distinct from expected_hash or r.payload_hash is distinct from private.meta_hash(r) then return jsonb_build_object('outcome','conflict');end if;
 if (r.result_json->>'eventCeilingPaise')::bigint<=0 or (r.result_json->>'offerUnprofitable')::boolean then return jsonb_build_object('outcome','economics_blocked');end if;
 return public.submit_workspace_approval(w,r.id,true,'publish_ad',private.meta_approval_payload(r));
end;$$;
create function public.check_meta_plan_gate(w uuid,plan_id uuid,expected_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r public.meta_campaign_plans;q public.approval_queue;valid boolean;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'meta_gate');return null;end if;
 select * into r from public.meta_campaign_plans where id=plan_id and workspace_id=w and agency_id=a;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'meta_gate',plan_id);return null;end if;
 select * into q from public.approval_queue where workspace_id=w and agency_id=a and request_key=r.id;
 valid:=coalesce(r.payload_hash=expected_hash and r.payload_hash=private.meta_hash(r) and q.action_type='publish_ad' and q.status in ('approved','simulated') and q.reviewed_by is not null and q.payload_json=private.meta_approval_payload(r) and q.diff_preview=private.approval_preview(q.action_type,q.payload_json) and q.payload_hash=private.approval_hash(q.action_type,q.payload_json,q.diff_preview) and (r.result_json->>'eventCeilingPaise')::bigint>0 and not (r.result_json->>'offerUnprofitable')::boolean,false);
 return jsonb_build_object('outcome',case when valid then 'ok' else 'blocked' end,'humanApprovalRecorded',valid,'approvalStatus',q.status,'approvalId',q.id,'complianceVerified',false,'launchAllowed',false);
end;$$;
revoke all on function private.meta_concepts(),private.meta_validate(jsonb),private.meta_plan(jsonb,jsonb,jsonb),private.meta_hash(public.meta_campaign_plans),private.meta_json(public.meta_campaign_plans),private.meta_approval_payload(public.meta_campaign_plans) from public,anon,authenticated;
grant execute on function private.meta_json(public.meta_campaign_plans) to authenticated;
revoke all on function public.list_meta_studio(uuid),public.create_meta_plan(uuid,jsonb),public.submit_meta_plan(uuid,uuid,text),public.check_meta_plan_gate(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.list_meta_studio(uuid),public.create_meta_plan(uuid,jsonb),public.submit_meta_plan(uuid,uuid,text),public.check_meta_plan_gate(uuid,uuid,text) to authenticated;
commit;
