begin;
alter table private.workspace_access_denials drop constraint workspace_access_denials_operation_check;
alter table private.workspace_access_denials add constraint workspace_access_denials_operation_check check(operation in
 ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','stack_review'));
create or replace function private.record_workspace_denial(w uuid, op text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if (select auth.uid()) is null or w is null or op not in ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','stack_review') then raise exception 'invalid audit request';end if;
 if exists (select 1 from public.workspace_members m where m.workspace_id=w and m.user_id=(select auth.uid())
 and (op in ('read','economics_read') or (op='rename' and m.role in ('owner','admin'))
 or (op='economics_save' and m.role in ('owner','admin','manager'))
 or (op in ('approval_read','approval_submit','brain_read','brain_submit','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create') and m.role in ('owner','admin','manager','editor'))
 or (op in ('approval_review','approval_simulate','stack_review') and m.role in ('owner','admin','manager'))
 or (op='brain_review' and m.role='owner'))) then return;end if;
 insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation) values((select auth.uid()),w,op);
end;$$;


create table public.path_blueprints(
 id uuid primary key default gen_random_uuid(),agency_id uuid not null,workspace_id uuid not null,
 created_at timestamptz not null default now(),created_by uuid not null references auth.users(id),
 offer_id uuid not null,offer_hash text not null check(offer_hash ~ '^[a-f0-9]{64}$'),
 template_version integer not null default 1 check(template_version=1),
 input_json jsonb not null,funnel_type text not null check(funnel_type in ('direct','lead_magnet','workshop','whatsapp','call_booking','ecommerce')),
 recommendation text not null check(recommendation in ('direct','lead_magnet','workshop','whatsapp','call_booking','ecommerce')),
 result_json jsonb not null,payload_hash text not null check(payload_hash ~ '^[a-f0-9]{64}$'),
 unique(agency_id,workspace_id,id),foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 foreign key(agency_id,workspace_id,offer_id) references public.stack_offer_versions(agency_id,workspace_id,id)
);
alter table public.path_blueprints enable row level security;
revoke all on public.path_blueprints from public,anon,authenticated;
grant select on public.path_blueprints to authenticated;
create policy path_read on public.path_blueprints for select to authenticated using(private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));
create index path_workspace_idx on public.path_blueprints(workspace_id,created_at desc);
create function private.guard_path_blueprint() returns trigger language plpgsql set search_path='' as $$begin raise exception 'immutable PATH blueprint';end;$$;
create trigger path_immutable before update or delete on public.path_blueprints for each row execute function private.guard_path_blueprint();

create function private.path_offer_option(r public.stack_offer_versions) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',r.id,'payload_hash',r.payload_hash,'goal',r.input_json->'goal','avatar',r.input_json->'avatar','entryPricePaise',r.input_json->'entryPricePaise','specificOutcome',r.input_json->'specificOutcome','deliveryScope',r.input_json->'deliveryScope','deliveryDays',r.input_json->'deliveryDays','tiers',(select jsonb_agg(jsonb_build_object('scope',t->'scope','pricePaise',t->'pricePaise') order by i) from jsonb_array_elements(r.input_json->'tiers') with ordinality as q(t,i)))
$$;
create function private.path_json(r public.path_blueprints) returns jsonb language sql stable set search_path='' as $$select to_jsonb(r)-'agency_id'-'workspace_id'$$;
create function private.path_addon(x jsonb) returns numeric language plpgsql immutable set search_path='' as $$
declare p bigint;r bigint;
begin
 if jsonb_typeof(x) is distinct from 'object' then raise exception 'invalid add-on';end if;
 if (select count(*) from jsonb_object_keys(x))<>4 or not(x ?& array['label','pricePaise','takeRateBps','defaultSelected']) or x->'defaultSelected' is distinct from 'false'::jsonb then raise exception 'add-ons must be optional and unticked';end if;
 p=private.stack_integer(x->'pricePaise',0,5000000000);r=private.stack_integer(x->'takeRateBps',0,10000);
 if p=0 then
   if r<>0 or x->'label' is distinct from '""'::jsonb then raise exception 'invalid disabled add-on';end if;
 else perform private.stack_text(x->'label',100);end if;
 return p::numeric*r;
end;$$;
create function private.path_validate(x jsonb) returns void language plpgsql immutable set search_path='' as $$
declare k text;
begin
 if jsonb_typeof(x) is distinct from 'object' then raise exception 'invalid PATH input';end if;
 if (select count(*) from jsonb_object_keys(x))<>11 or not(x ?& array['offerId','offerHash','goal','readiness','selection','tier','adHeadline','quickProof','objections','bump','upsell']) then raise exception 'invalid PATH fields';end if;
 if jsonb_typeof(x->'offerId') is distinct from 'string' or x->>'offerId' !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' or jsonb_typeof(x->'offerHash') is distinct from 'string' or x->>'offerHash' !~ '^[a-f0-9]{64}$' then raise exception 'invalid offer version';end if;
 foreach k in array array['goal','readiness','selection','tier'] loop if jsonb_typeof(x->k) is distinct from 'string' then raise exception 'invalid option';end if;end loop;
 if x->>'goal' not in ('sale','email_lead','workshop','conversation','consultation','cart') or x->>'readiness' not in ('cold','warm') or x->>'selection' not in ('auto','direct','lead_magnet','workshop','whatsapp','call_booking','ecommerce') or x->>'tier' not in ('entry','good','better','best') then raise exception 'invalid option';end if;
 perform private.stack_text(x->'adHeadline',200);
 foreach k in array array['quickProof','objections'] loop
   if jsonb_typeof(x->k) is distinct from 'string' or char_length(x->>k)>2000 then raise exception 'invalid text';end if;
   if x->>k ~ '[^[:space:]]' then perform private.stack_text(x->k,2000);end if;
 end loop;
 perform private.path_addon(x->'bump');perform private.path_addon(x->'upsell');
end;$$;
create function private.path_recommend(goal text,readiness text,base bigint) returns text language sql immutable set search_path='' as $$
 select case goal when 'email_lead' then 'lead_magnet' when 'workshop' then 'workshop' when 'conversation' then 'whatsapp' when 'consultation' then 'call_booking' when 'cart' then 'ecommerce' else case when readiness='warm' then 'direct' when base>=1000000 then 'call_booking' else 'lead_magnet' end end
$$;
revoke all on function private.guard_path_blueprint(),private.path_offer_option(public.stack_offer_versions),private.path_json(public.path_blueprints),private.path_addon(jsonb),private.path_validate(jsonb),private.path_recommend(text,text,bigint) from public,anon,authenticated;
grant execute on function private.path_offer_option(public.stack_offer_versions),private.path_json(public.path_blueprints) to authenticated;

create function public.list_path_blueprints(w uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r jsonb;
begin
 select jsonb_build_object('workspaceName',x.name,'role',x.role,
 'offers',coalesce((select jsonb_agg(private.path_offer_option(o) order by o.created_at desc,o.id) from public.stack_offer_versions o where o.agency_id=x.agency_id and o.workspace_id=w and o.status='approved' and (o.id in (select q.id from public.stack_offer_versions q where q.workspace_id=w and q.agency_id=x.agency_id and q.status='approved' order by q.created_at desc,q.id limit 30) or o.id in (select p.offer_id from public.path_blueprints p where p.workspace_id=w and p.agency_id=x.agency_id order by p.created_at desc,p.id limit 30))),'[]'::jsonb),
 'blueprints',coalesce((select jsonb_agg(private.path_json(p) order by p.created_at desc,p.id) from (select q.* from public.path_blueprints q where q.workspace_id=w and q.agency_id=x.agency_id order by q.created_at desc,q.id limit 30)p),'[]'::jsonb)) into r
 from public.list_my_workspaces() x where x.id=w and x.role in ('owner','admin','manager','editor');
 if r is null then perform private.record_workspace_denial(w,'path_read');end if;return r;
end;$$;
create function public.create_path_blueprint(w uuid,x jsonb,privacy_reviewed boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());o public.stack_offer_versions;r public.path_blueprints;base bigint;rec text;chosen text;b numeric;u numeric;res jsonb;
begin
 if actor is null then raise exception 'authentication required';end if;
 select m.agency_id into a from public.workspace_members m where m.workspace_id=w and m.user_id=actor and m.role in ('owner','admin','manager','editor') for share;
 if not found then perform private.record_workspace_denial(w,'path_create');return null;end if;
 if privacy_reviewed is distinct from true then raise exception 'privacy acknowledgment required';end if;
 perform private.path_validate(x);
 select * into o from public.stack_offer_versions where agency_id=a and workspace_id=w and id=(x->>'offerId')::uuid for share;
 if not found then insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation,attempted_resource_id) values(actor,w,'path_create',(x->>'offerId')::uuid);return null;end if;
 if o.status<>'approved' or o.payload_hash is distinct from x->>'offerHash' or o.payload_hash is distinct from private.stack_hash(o.input_json) or not private.validate_stack(o.input_json) then return jsonb_build_object('outcome','conflict');end if;
 base=case x->>'tier' when 'entry' then (o.input_json->>'entryPricePaise')::bigint else (o.input_json->'tiers'->(case x->>'tier' when 'good' then 0 when 'better' then 1 else 2 end)->>'pricePaise')::bigint end;
 rec=private.path_recommend(x->>'goal',x->>'readiness',base);chosen=case when x->>'selection'='auto' then rec else x->>'selection' end;
 if chosen='workshop' and (x->>'tier'<>'entry' or base<>9900) then return jsonb_build_object('outcome','workshop_price');end if;
 b=private.path_addon(x->'bump');u=private.path_addon(x->'upsell');
 res=jsonb_build_object('basePaise',base,'checkoutPaise',floor((base::numeric*10000+b+5000)/10000),'projectedPaise',floor((base::numeric*10000+b+u+5000)/10000));
 insert into public.path_blueprints(agency_id,workspace_id,created_by,offer_id,offer_hash,input_json,funnel_type,recommendation,result_json,payload_hash) values(a,w,actor,o.id,o.payload_hash,x,chosen,rec,res,private.stack_hash(jsonb_build_object('version',1,'input',x,'type',chosen,'recommendation',rec,'result',res))) returning * into r;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'path_created',r.id,jsonb_build_object('payload_hash',r.payload_hash,'offer_id',o.id,'offer_hash',o.payload_hash,'external_inference',false,'planning_only',true));
 return jsonb_build_object('outcome','ok','blueprint',private.path_json(r));
end;$$;
revoke all on function public.list_path_blueprints(uuid),public.create_path_blueprint(uuid,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.list_path_blueprints(uuid),public.create_path_blueprint(uuid,jsonb,boolean) to authenticated;
commit;
