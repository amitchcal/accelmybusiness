begin;
alter table private.workspace_access_denials drop constraint workspace_access_denials_operation_check;
alter table private.workspace_access_denials add constraint workspace_access_denials_operation_check check(operation in
 ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','stack_review','landing_review','micro_review','compliance_review'));
create or replace function private.record_workspace_denial(w uuid, op text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if (select auth.uid()) is null or w is null or op not in ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','stack_review','landing_review','micro_review','compliance_review') then raise exception 'invalid audit request';end if;
 if exists (select 1 from public.workspace_members m where m.workspace_id=w and m.user_id=(select auth.uid())
 and (op in ('read','economics_read') or (op='rename' and m.role in ('owner','admin'))
 or (op='economics_save' and m.role in ('owner','admin','manager'))
 or (op in ('approval_read','approval_submit','brain_read','brain_submit','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate') and m.role in ('owner','admin','manager','editor'))
 or (op in ('approval_review','approval_simulate','stack_review','landing_review','micro_review','compliance_review') and m.role in ('owner','admin','manager'))
 or (op='brain_review' and m.role='owner'))) then return;end if;
 insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation) values((select auth.uid()),w,op);
end;$$;



create function private.compliance_rules() returns table(id text,framework text,title text,inspect text,pattern text,remediation text)
language sql immutable set search_path='' as $$ values
('false_urgency','CCPA','False urgency','Resetting timers, invented deadlines or fake stock limits','reset(s|ting)? (the )?(countdown|timer)|fake (stock|scarcity|deadline)|only [0-9]+ (left|remaining)|offer ends in','Use real inventory and deadlines; show what happens when time expires.'),
('basket_sneaking','CCPA','Basket sneaking','Pre-ticked extras or charges added without consent','pre[- ]?(ticked|checked|selected) (order bump|add[- ]?on|extra|insurance)|<input[^>]*[[:space:]]checked([[:space:]=/>]|$)','Remove default paid extras; require an affirmative selection.'),
('confirm_shaming','CCPA','Confirm shaming','Decline links use guilt, fear or shame','no[ ,]+(i (prefer|want|like) (to |being )?(stay |be )?(poor|fat|stupid|fail|struggle)|i don.t (care|want to succeed))|no thanks[, ]+i (prefer|want)','Use a neutral decline choice with equal visibility.'),
('forced_action','CCPA','Forced action','Unrelated signup, permissions or purchases required','must (install|subscribe|share contacts|buy another)|required to buy another','Let customers complete the intended task without unrelated conditions.'),
('subscription_trap','CCPA','Subscription trap','Cancellation hidden or substantially harder than signup','cannot cancel|no way to cancel|cancel(lation)? (only by|not available)','Provide clear subscription terms and an accessible cancellation path.'),
('interface_interference','CCPA','Interface interference','Obscured choices, misleading buttons or inaccessible exits','hide (the )?(decline|close|cancel|opt[- ]?out) (button|link)|disable (the )?back button','Make choices, exits and costs equally understandable and accessible.'),
('bait_switch','CCPA','Bait and switch','Advertised offer unavailable and replaced without choice','advertised (offer|product) unavailable|switch to (a )?more expensive','Deliver the advertised offer or obtain informed agreement to alternatives.'),
('drip_pricing','CCPA','Drip pricing / GST','Hidden tax, fees or total payable only at the end','hidden (gst|tax|fee|charge)|gst (extra|added at checkout)|before gst|fees revealed at checkout|tax(es)? not included','Disclose total payable and itemized mandatory charges before purchase.'),
('disguised_ads','CCPA','Disguised advertisements','Paid promotion masquerading as neutral editorial or organic advice','disguis(e|ed) (ad|advertisement)|hide (the )?(sponsored|ad) label|undisclosed paid promotion','Label sponsored content clearly and disclose material relationships.'),
('nagging','CCPA','Nagging','Repeated requests after decline or dismissal','repeat (the )?(popup|prompt) after decline|keep prompting until|cannot dismiss (the )?popup','Respect dismissal and avoid repeated interruption.'),
('trick_wording','CCPA','Trick wording','Double negatives or ambiguous consent labels','uncheck to not|do not uncheck|don.t not agree','Use positive plain-language choices with unambiguous effects.'),
('saas_billing','CCPA','SaaS billing','Unexpected renewal or continued charges after cancellation','charge after cancellation|renew without notice|hidden auto[- ]?renew','Disclose billing cycle and renewal; honor cancellation and refund terms.'),
('rogue_malware','CCPA','Rogue malware','Misleading security warnings or unwanted software installation','your device is infected|install now to remove virus|fake security alert','Remove scareware or unrequested downloads; validate software and warnings.'),
('income_claim','ASCI / Google / Meta','Income and financial claims','Unsupported earnings, returns or guaranteed outcomes','guaranteed (income|returns?|profits?|earnings|financial gain)|earn.{0,30}(per day|per month|in [0-9]+ days)|risk[- ]free returns','Remove promises or substantiate specific claims with qualified evidence and conditions.'),
('health_claim','ASCI / Google / Meta','Health and outcome claims','Unsupported cures, weight-loss or treatment promises','guaranteed (weight loss|cure)|cure(s)? (diabetes|cancer|fatty liver)|lose [0-9]+ ?(kg|kilos|pounds)|miracle cure','Remove unsupported medical or outcome claims; obtain qualified review.'),
('proof','ASCI','Evidence and testimonials','Claims, endorsements or testimonials without documented support','fake testimonial|fabricated (review|testimonial)|\[proof\]|\[testimonial needed\]|\[verify\]','Substantiate claims and use only real, authorized endorsements.'),
('whatsapp_consent','DPDP readiness','WhatsApp consent','Missing specific opt-in for WhatsApp follow-up (or verify no such channel)','whatsapp (without consent|opt[- ]?in preselected)|auto[- ]?subscribe to whatsapp','Request a clear, optional channel-specific opt-in when applicable.'),
('email_consent','DPDP readiness','Email consent','Missing specific opt-in for email marketing (or verify no such channel)','email (without consent|opt[- ]?in preselected)|auto[- ]?subscribe to email','Separate marketing consent and provide withdrawal controls.'),
('privacy_notice','DPDP readiness','Privacy notice & withdrawal','Missing purpose, data notice, withdrawal or retention information','no privacy notice|cannot withdraw consent|collect data without notice','Explain data use and provide accessible rights and withdrawal mechanisms.'),
('policy_links','Internal launch policy / consumer transparency','Refund, terms and privacy links','Missing, placeholder or inaccessible applicable policy links','\[(privacy|terms|refund) link needed\]|missing (refund|terms|privacy) (link|policy)','Provide working, applicable policy links and verify their contents.'),
('personal_attributes','Meta','Personal attributes','Copy asserts or implies a sensitive attribute of the reader','are you (diabetic|obese|depressed|in debt|overweight)|your (diabetes|depression|debt|obesity)','Use neutral product-focused language rather than identifying the reader’s characteristics.'),
('misrepresentation','Google / Meta / ASCI','Misrepresentation and offer accuracy','Misleading affiliation, pricing, availability or identity','officially endorsed without|fake (endorsement|affiliation)|no fees.{0,40}hidden fee|guaranteed approval','Verify identity, availability, material terms and claims against the destination.')
$$;
create function private.compliance_findings(kind text,copy text, observations jsonb) returns jsonb language sql immutable set search_path='' as $$
 select jsonb_agg(jsonb_build_object('id',r.id,'state',case when copy ~* r.pattern or missing.reason is not null or observations->>r.id='issue' then 'blocked' when observations->>r.id='clear' then 'observed_clear' else 'unknown' end,
 'signal',case when copy ~* r.pattern then substring(copy from ('(?i)(' || r.pattern || ')')) else missing.reason end) order by r.id)
 from private.compliance_rules() r cross join lateral (select case
 when r.id='policy_links' and kind in ('landing','checkout') and not (copy ~* 'refund[^[:alnum:]]{1,12}https://[^[:space:]<>]+' and copy ~* 'terms[^[:alnum:]]{1,12}https://[^[:space:]<>]+' and copy ~* 'privacy[^[:alnum:]]{1,12}https://[^[:space:]<>]+') then 'Missing labeled HTTPS Refund, Terms or Privacy link in submitted evidence.'
 when r.id='whatsapp_consent' and copy ~* 'whatsapp' and copy !~* '(opt[- ]?in|consent|agree|permission)[^.!?;\n]{0,80}whatsapp|whatsapp[^.!?;\n]{0,80}(opt[- ]?in|consent|agree|permission)' then 'WhatsApp mentioned without explicit consent wording in submitted evidence.'
 when r.id='email_consent' and copy ~* 'email' and copy !~* '(opt[- ]?in|consent|agree|permission)[^.!?;\n]{0,80}email|email[^.!?;\n]{0,80}(opt[- ]?in|consent|agree|permission)' then 'Email mentioned without explicit consent wording in submitted evidence.'
 else null end reason) missing
$$;
create table public.compliance_audits(
 id uuid primary key default gen_random_uuid(),agency_id uuid not null,workspace_id uuid not null,
 created_at timestamptz not null default now(),created_by uuid not null references auth.users(id),
 kind text not null check(kind in ('landing','checkout','ad')),copy_text text not null,observations jsonb not null,findings jsonb not null,
 landing_id uuid,landing_hash text,rule_version integer not null default 1 check(rule_version=1),
 payload_hash text not null check(payload_hash ~ '^[a-f0-9]{64}$'),
 reviewed_by uuid references auth.users(id),reviewed_at timestamptz,status text not null default 'pending_review' check(status in ('pending_review','cleared','rejected')),
 unique(agency_id,workspace_id,id),foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 foreign key(agency_id,workspace_id,landing_id) references public.landing_drafts(agency_id,workspace_id,id),
 check((landing_id is null)=(landing_hash is null)),check((status='pending_review' and reviewed_by is null and reviewed_at is null) or (status<>'pending_review' and reviewed_by is not null and reviewed_at is not null))
);
alter table public.compliance_audits enable row level security;
revoke all on public.compliance_audits from public,anon,authenticated;
grant select on public.compliance_audits to authenticated;
create policy compliance_read on public.compliance_audits for select to authenticated using(private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));
create index compliance_workspace_idx on public.compliance_audits(workspace_id,created_at desc);
create function private.compliance_hash(r public.compliance_audits) returns text language sql immutable set search_path='' as $$
 select private.stack_hash(jsonb_build_object('version',r.rule_version,'kind',r.kind,'copy',r.copy_text,'observations',r.observations,'findings',r.findings,'landing_id',r.landing_id,'landing_hash',r.landing_hash))
$$;
create function private.compliance_json(r public.compliance_audits) returns jsonb language sql stable set search_path='' as $$select to_jsonb(r)-'agency_id'-'workspace_id'$$;
create function private.guard_compliance_audit() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='DELETE' then raise exception 'immutable audit';end if;
 if old.status<>'pending_review' or new.status not in ('cleared','rejected') or (to_jsonb(old)-array['status','reviewed_by','reviewed_at']) is distinct from (to_jsonb(new)-array['status','reviewed_by','reviewed_at']) then raise exception 'immutable audit';end if;
 return new;
end;$$;
create trigger compliance_immutable before update or delete on public.compliance_audits for each row execute function private.guard_compliance_audit();
create function public.list_compliance_audits(w uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r jsonb;
begin
 select jsonb_build_object('workspaceName',x.name,'role',x.role,
 'audits',coalesce((select jsonb_agg(private.compliance_json(q) order by q.created_at desc,q.id) from (select * from public.compliance_audits where workspace_id=w and agency_id=x.agency_id order by created_at desc,id limit 30)q),'[]'::jsonb),
 'landings',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'hash',d.payload_hash,'headline',d.context_json->>'headline') order by d.created_at desc,d.id) from (select * from public.landing_drafts where workspace_id=w and agency_id=x.agency_id order by created_at desc,id limit 30)d),'[]'::jsonb)) into r
 from public.list_my_workspaces() x where x.id=w and x.role in ('owner','admin','manager','editor');
 if r is null then perform private.record_workspace_denial(w,'compliance_read');end if;return r;
end;$$;
create function public.create_compliance_audit(w uuid,x jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r public.compliance_audits;d public.landing_drafts;k text;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'compliance_create');return null;end if;
 if jsonb_typeof(x) is distinct from 'object' or not(x ?& array['kind','copy','observations','landingId','landingHash','privacyReviewed']) or (select count(*) from jsonb_object_keys(x))<>6 or x->'privacyReviewed' is distinct from 'true'::jsonb or x->>'kind' is null or x->>'kind' not in ('landing','checkout','ad') then raise exception 'invalid audit';end if;
 if jsonb_typeof(x->'observations') is distinct from 'object' or (select count(*) from jsonb_object_keys(x->'observations'))<>(select count(*) from private.compliance_rules()) then raise exception 'invalid observations';end if;
 for k in select id from private.compliance_rules() loop
 if x->'observations'->>k is null or x->'observations'->>k not in ('unknown','clear','issue') then raise exception 'invalid observation';end if;end loop;
 r.agency_id=a;r.workspace_id=w;r.created_by=actor;r.kind=x->>'kind';r.observations=x->'observations';r.rule_version=1;
 if x->'landingId' is distinct from 'null'::jsonb then
 if r.kind<>'landing' or x->'copy' is distinct from '""'::jsonb or x->>'landingId' is null then raise exception 'invalid landing selection';end if;
 select * into d from public.landing_drafts where id=(x->>'landingId')::uuid and workspace_id=w and agency_id=a;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'compliance_create',(x->>'landingId')::uuid);return null;end if;
 if d.payload_hash is distinct from x->>'landingHash' or d.payload_hash is distinct from private.landing_hash(d.path_id,d.path_hash,d.brain_id,d.brain_hash,d.format,d.context_json) then return jsonb_build_object('outcome','conflict');end if;
 r.landing_id=d.id;r.landing_hash=d.payload_hash;
 r.copy_text=concat_ws(E'\n',d.context_json->>'headline',d.context_json->'copy'->>'audience',d.context_json->'copy'->>'offer',d.context_json->'copy'->>'faq','[PROOF] [TESTIMONIAL NEEDED] [PRIVACY LINK NEEDED] [TERMS LINK NEEDED] [REFUND LINK NEEDED]',case when d.context_json->>'funnelType' in ('direct','ecommerce','workshop') then 'before GST' end);
 r.observations=r.observations||jsonb_build_object('whatsapp_consent','issue','email_consent','issue','privacy_notice','issue','policy_links','issue','proof','issue');
 else
 if x->'landingHash' is distinct from 'null'::jsonb then raise exception 'invalid source hash';end if;
 perform private.stack_text(x->'copy',16000);r.copy_text=x->>'copy';
 end if;
 r.findings=private.compliance_findings(r.kind,r.copy_text,r.observations);r.payload_hash=private.compliance_hash(r);
 insert into public.compliance_audits(agency_id,workspace_id,created_by,kind,copy_text,observations,findings,landing_id,landing_hash,payload_hash)
 values(a,w,actor,r.kind,r.copy_text,r.observations,r.findings,r.landing_id,r.landing_hash,r.payload_hash) returning * into r;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'compliance_audit_created',r.id,jsonb_build_object('payload_hash',r.payload_hash,'rule_version',1));
 return jsonb_build_object('outcome','ok','audit',private.compliance_json(r));
end;$$;
create function public.review_compliance_audit(w uuid,audit_id uuid,expected_hash text,decision text,acknowledged boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r public.compliance_audits;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role in ('owner','admin','manager') for share;
 if not found then perform private.record_workspace_denial(w,'compliance_review');return null;end if;
 if acknowledged is distinct from true or decision is null or decision not in ('clear','reject') then raise exception 'invalid review';end if;
 select * into r from public.compliance_audits where id=audit_id and workspace_id=w and agency_id=a for update;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'compliance_review',audit_id);return null;end if;
 if r.status<>'pending_review' or r.payload_hash is distinct from expected_hash or r.payload_hash is distinct from private.compliance_hash(r) or r.findings is distinct from private.compliance_findings(r.kind,r.copy_text,r.observations) then return jsonb_build_object('outcome','conflict');end if;
 if decision='clear' and exists(select 1 from jsonb_array_elements(r.findings) f where f->>'state'<>'observed_clear') then return jsonb_build_object('outcome','blocked');end if;
 update public.compliance_audits set status=case when decision='clear' then 'cleared' else 'rejected' end,reviewed_by=actor,reviewed_at=now() where id=r.id returning * into r;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'compliance_audit_'||r.status,r.id,jsonb_build_object('payload_hash',r.payload_hash,'rule_version',1,'launch_allowed',false));
 return jsonb_build_object('outcome','ok','audit',private.compliance_json(r));
end;$$;
-- Exact-version compliance-only prerequisite for future publication paths. Never grants launch itself.
create function public.check_compliance_gate(w uuid,audit_id uuid,expected_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r public.compliance_audits;allowed boolean;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'compliance_gate');return null;end if;
 select * into r from public.compliance_audits where id=audit_id and workspace_id=w and agency_id=a;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'compliance_gate',audit_id);return null;end if;
 allowed:=coalesce(r.rule_version=1 and r.status='cleared' and r.reviewed_by is not null and r.payload_hash=expected_hash and r.payload_hash=private.compliance_hash(r) and r.findings=private.compliance_findings(r.kind,r.copy_text,r.observations) and not exists(select 1 from jsonb_array_elements(r.findings) f where f->>'state'<>'observed_clear'),false);
 return jsonb_build_object('outcome',case when allowed then 'ok' else 'blocked' end,'complianceCleared',allowed,'payloadHash',r.payload_hash,'launchAllowed',false);
end;$$;
revoke all on function private.compliance_rules(),private.compliance_findings(text,text,jsonb),private.compliance_hash(public.compliance_audits),private.compliance_json(public.compliance_audits),private.guard_compliance_audit() from public,anon,authenticated;
grant execute on function private.compliance_json(public.compliance_audits) to authenticated;
revoke all on function public.list_compliance_audits(uuid),public.create_compliance_audit(uuid,jsonb),public.review_compliance_audit(uuid,uuid,text,text,boolean),public.check_compliance_gate(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.list_compliance_audits(uuid),public.create_compliance_audit(uuid,jsonb),public.review_compliance_audit(uuid,uuid,text,text,boolean),public.check_compliance_gate(uuid,uuid,text) to authenticated;
commit;
