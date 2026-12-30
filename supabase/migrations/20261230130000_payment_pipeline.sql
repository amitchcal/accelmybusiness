begin;
alter table private.workspace_access_denials drop constraint workspace_access_denials_operation_check;
alter table private.workspace_access_denials add constraint workspace_access_denials_operation_check check(operation in
 ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run','seo_read','seo_review','geo_read','geo_review','content_read','content_create','gbp_read','gbp_save','gbp_event','crm_read','crm_move','crm_config','crm_ack','drip_read','drip_write','drip_review','payment_read','payment_owner','content_review','content_schedule','stack_review','landing_review','micro_review','compliance_review'));
create or replace function private.record_workspace_denial(w uuid, op text) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if (select auth.uid()) is null or w is null or op not in ('read','rename','economics_read','economics_save','approval_read','approval_submit','approval_review','approval_simulate','brain_read','brain_submit','brain_review','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run','seo_read','seo_review','geo_read','geo_review','content_read','content_create','gbp_read','gbp_save','gbp_event','crm_read','crm_move','crm_config','crm_ack','drip_read','drip_write','drip_review','payment_read','payment_owner','content_review','content_schedule','stack_review','landing_review','micro_review','compliance_review') then raise exception 'invalid audit request';end if;
 if exists (select 1 from public.workspace_members m where m.workspace_id=w and m.user_id=(select auth.uid())
 and (op in ('read','economics_read') or (op='rename' and m.role in ('owner','admin'))
 or (op='economics_save' and m.role in ('owner','admin','manager'))
 or (op in ('approval_read','approval_submit','brain_read','brain_submit','brain_search','brain_stress','skill_read','skill_save','skill_run','privacy_read','privacy_preview','privacy_review','research_read','research_run','stack_read','stack_create','path_read','path_create','landing_read','landing_create','micro_read','micro_create','micro_export','compliance_read','compliance_create','compliance_gate','meta_read','meta_create','meta_submit','meta_gate','google_read','google_create','google_submit','google_export','diagnostics_read','diagnostics_run','seo_read','geo_read','content_read','content_create','gbp_read','gbp_save','gbp_event','crm_read','crm_move','crm_ack','drip_read','drip_write','payment_read') and m.role in ('owner','admin','manager','editor'))
 or (op in ('approval_review','approval_simulate','stack_review','landing_review','micro_review','compliance_review','seo_review','geo_review','content_review','content_schedule') and m.role in ('owner','admin','manager'))
 or (op in ('brain_review','crm_config','drip_review','payment_owner') and m.role='owner'))) then return;end if;
 insert into private.workspace_access_denials(actor_id,attempted_workspace_id,operation) values((select auth.uid()),w,op);
end;$$;







-- US-7.3 sandbox orders and signed capture reconciliation, no provider delivery.
create table private.payment_test_keys(
 agency_id uuid not null,workspace_id uuid primary key,account_id text not null check(account_id~'^acc_[A-Za-z0-9]{4,64}$'),
 secret bytea not null check(octet_length(secret) between 16 and 128),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id)
);
alter table private.payment_test_keys enable row level security;
revoke all on private.payment_test_keys from public,anon,authenticated;
-- Provision only an approved TEST account's webhook secret at deployment, no migration seed.
create function private.payment_signature(k bytea,raw text,sig text) returns boolean language plpgsql immutable set search_path='' as $$
declare inner_pad bytea:=decode(repeat('36',64),'hex');outer_pad bytea:=decode(repeat('5c',64),'hex');expected bytea;supplied bytea;i integer;difference integer:=0;
begin
 if k is null or raw is null or sig is null or sig!~'^[a-f0-9]{64}$' then return false;end if;
 if octet_length(k)>64 then k=sha256(k);end if;
 for i in 0..octet_length(k)-1 loop inner_pad=set_byte(inner_pad,i,get_byte(inner_pad,i)#get_byte(k,i));outer_pad=set_byte(outer_pad,i,get_byte(outer_pad,i)#get_byte(k,i));end loop;
 expected=sha256(outer_pad||sha256(inner_pad||convert_to(raw,'UTF8')));supplied=decode(sig,'hex');
 for i in 0..31 loop difference=difference|(get_byte(expected,i)#get_byte(supplied,i));end loop;
 return difference=0;
end;$$;
alter table public.payments add column payment_mode text not null default 'legacy' check(payment_mode in ('legacy','test')),add column order_input jsonb,add column order_hash text,add column request_key uuid,add column captured_at timestamptz;
alter table public.payments add constraint payment_test_shape check(payment_mode='legacy' or (lead_id is not null and order_input is not null and order_hash is not null and order_hash~'^[a-f0-9]{64}$' and request_key is not null and status in ('pending','paid') and ((status='pending' and captured_at is null and razorpay_payment_id is null and capi_event_id is null) or (status='paid' and captured_at is not null and razorpay_payment_id is not null and capi_event_id is not null)) and capi_sent_at is null));
create unique index payment_test_requests on public.payments(workspace_id,request_key) where payment_mode='test';
create function private.payment_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if old.payment_mode='legacy' then if tg_op='DELETE' then return old;end if;if new.payment_mode<>'legacy' then raise exception 'legacy mode immutable';end if;return new;end if;
 if tg_op='DELETE' or (new.id,new.agency_id,new.workspace_id,new.created_at,new.lead_id,new.razorpay_order_id,new.amount_paise,new.gst_amount_paise,new.payment_mode,new.order_input,new.order_hash,new.request_key) is distinct from (old.id,old.agency_id,old.workspace_id,old.created_at,old.lead_id,old.razorpay_order_id,old.amount_paise,old.gst_amount_paise,old.payment_mode,old.order_input,old.order_hash,old.request_key) or old.status<>'pending' or new.status<>'paid' then raise exception 'immutable test order or invalid transition';end if;
 return new;
end;$$;
create trigger payment_test_guard before update or delete on public.payments for each row execute function private.payment_guard();
create table public.payment_capture_events(
 id uuid primary key default gen_random_uuid(),agency_id uuid not null,workspace_id uuid not null,created_at timestamptz not null default now(),
 event_ref text not null,body_hash text not null check(body_hash~'^[a-f0-9]{64}$'),payment_id uuid not null,provider_payment_ref text not null,
 unique(workspace_id,event_ref),foreign key(agency_id,workspace_id,payment_id) references public.payments(agency_id,workspace_id,id)
);
alter table public.payment_capture_events enable row level security;
revoke all on public.payment_capture_events from public,anon,authenticated;
grant select on public.payment_capture_events to authenticated;
create policy payment_capture_read on public.payment_capture_events for select to authenticated using(private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));
create trigger payment_capture_immutable before update or delete on public.payment_capture_events for each row execute function private.gbp_immutable();
create table public.payment_artifacts(
 id uuid primary key default gen_random_uuid(),agency_id uuid not null,workspace_id uuid not null,payment_id uuid not null unique,created_at timestamptz not null default now(),
 invoice_draft jsonb not null,receipt_draft jsonb not null,capi_payload jsonb,capi_blocked_reason text,payload_hash text not null check(payload_hash~'^[a-f0-9]{64}$'),
 rehearsal_state text not null default 'pending' check(rehearsal_state in ('pending','simulated')),reviewed_by uuid references auth.users(id),reviewed_at timestamptz,
 foreign key(agency_id,workspace_id,payment_id) references public.payments(agency_id,workspace_id,id),
 check((capi_payload is null)<>(capi_blocked_reason is null)),check((rehearsal_state='pending' and reviewed_by is null and reviewed_at is null) or (rehearsal_state='simulated' and reviewed_by is not null and reviewed_at is not null))
);
alter table public.payment_artifacts enable row level security;
revoke all on public.payment_artifacts from public,anon,authenticated;
grant select on public.payment_artifacts to authenticated;
create policy payment_artifact_read on public.payment_artifacts for select to authenticated using(private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));
create function private.payment_artifact_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='DELETE' or (new.id,new.agency_id,new.workspace_id,new.payment_id,new.created_at,new.invoice_draft,new.receipt_draft,new.capi_payload,new.capi_blocked_reason,new.payload_hash) is distinct from (old.id,old.agency_id,old.workspace_id,old.payment_id,old.created_at,old.invoice_draft,old.receipt_draft,old.capi_payload,old.capi_blocked_reason,old.payload_hash) or old.rehearsal_state<>'pending' or new.rehearsal_state<>'simulated' then raise exception 'immutable payment artifact';end if;return new;
end;$$;
create trigger payment_artifact_guard before update or delete on public.payment_artifacts for each row execute function private.payment_artifact_guard();
create function private.payment_order_valid(x jsonb) returns boolean language plpgsql immutable set search_path='' as $$
begin
 return jsonb_typeof(x)='object' and (select count(*) from jsonb_object_keys(x))=10 and x ?& array['orderRef','netPaise','gstBps','supplierState','supplyState','description','sellerLabel','analyticsConsentRef','testAttested','checkoutKind']
 and jsonb_typeof(x->'orderRef')='string' and x->>'orderRef'~'^order_[A-Za-z0-9]{6,64}$'
 and jsonb_typeof(x->'netPaise')='number' and x->>'netPaise'~'^[1-9][0-9]{0,8}$' and jsonb_typeof(x->'gstBps')='number' and x->>'gstBps' in ('0','500','1200','1800','2800')
 and x->>'supplierState'~'^(0[1-9]|[12][0-9]|3[0-8])$' and x->>'supplyState'~'^(0[1-9]|[12][0-9]|3[0-8])$'
 and private.gbp_string(x->'sellerLabel',100,true) and not private.content_private(x->>'sellerLabel') and private.gbp_string(x->'description',200,true) and not private.content_private(x->>'description')
 and private.gbp_string(x->'analyticsConsentRef',128) and (x->>'analyticsConsentRef'='' or private.drip_ref(x->>'analyticsConsentRef')) and x->'testAttested'='true'::jsonb and x->>'checkoutKind' in ('checkout','payment_link');
exception when others then return false;end;$$;
create function public.register_test_order(w uuid,l uuid,k uuid,x jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());p public.payments;net bigint;gst bigint;h text;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role='owner' for share;
 if not found then perform private.record_workspace_denial(w,'payment_owner');return null;end if;
 if k is null or private.payment_order_valid(x) is distinct from true then return jsonb_build_object('outcome','invalid');end if;
 perform 1 from public.workspaces where id=w and agency_id=a for update;
 if not exists(select 1 from public.leads where workspace_id=w and agency_id=a and id=l) then return null;end if;
 h=private.stack_hash(jsonb_build_object('workspace',w,'lead',l,'mode','test','input',x));
 select * into p from public.payments where workspace_id=w and payment_mode='test' and request_key=k;
 if found then return jsonb_build_object('outcome',case when p.order_hash=h then 'ok' else 'conflict' end);end if;
 net=(x->>'netPaise')::bigint;gst=(net*(x->>'gstBps')::bigint+5000)/10000;
 insert into public.payments(agency_id,workspace_id,lead_id,razorpay_order_id,amount_paise,gst_amount_paise,payment_mode,order_input,order_hash,request_key) values(a,w,l,x->>'orderRef',net+gst,gst,'test',x,h,k) on conflict(razorpay_order_id) do nothing returning * into p;
 if not found then return jsonb_build_object('outcome','conflict');end if;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'payment_test_order_registered',p.id,jsonb_build_object('order_hash',h,'amount_paise',p.amount_paise));
 return jsonb_build_object('outcome','ok');
end;$$;
create function public.reconcile_test_capture(w uuid,raw text,sig text,event_ref_arg text) returns jsonb language plpgsql security definer set search_path='' as $$
declare cfg private.payment_test_keys;x jsonb;e jsonb;body_hash_arg text;p public.payments;ld public.leads;prior public.payment_capture_events;provider_id text;order_ref text;amount bigint;event_time bigint;event_id_arg text;invoice jsonb;receipt jsonb;capi jsonb;ud jsonb;blocked text;h text;intra boolean;ex jsonb;
begin
 if w is null or raw is null or octet_length(raw)>65536 or not private.drip_ref(event_ref_arg) then return jsonb_build_object('outcome','invalid');end if;
 select * into cfg from private.payment_test_keys where workspace_id=w;
 if not found or not private.payment_signature(cfg.secret,raw,sig) then return jsonb_build_object('outcome','unauthorized');end if;
 perform 1 from public.workspaces where id=w and agency_id=cfg.agency_id for update;
 select * into cfg from private.payment_test_keys where workspace_id=w for share;
 if not found or not private.payment_signature(cfg.secret,raw,sig) then return jsonb_build_object('outcome','unauthorized');end if;
 begin x=raw::jsonb;exception when others then return jsonb_build_object('outcome','invalid');end;
 if jsonb_typeof(x) is distinct from 'object' or x->>'account_id' is distinct from cfg.account_id then return jsonb_build_object('outcome','unauthorized');end if;
 if x->>'event' is distinct from 'payment.captured' then return jsonb_build_object('outcome','ignored');end if;
 e=x#>'{payload,payment,entity}';provider_id=e->>'id';order_ref=e->>'order_id';
 if jsonb_typeof(e) is distinct from 'object' or e->>'entity' is distinct from 'payment' or provider_id is null or provider_id!~'^pay_[A-Za-z0-9]{6,64}$' or order_ref is null or order_ref!~'^order_[A-Za-z0-9]{6,64}$' or e->>'status' is distinct from 'captured' or e->'captured' is distinct from 'true'::jsonb or e->>'currency' is distinct from 'INR' or jsonb_typeof(e->'amount') is distinct from 'number' or e->>'amount'!~'^[1-9][0-9]{0,9}$' or jsonb_typeof(x->'created_at') is distinct from 'number' or x->>'created_at'!~'^[0-9]{1,10}$' then return jsonb_build_object('outcome','invalid');end if;
 amount=(e->>'amount')::bigint;event_time=(x->>'created_at')::bigint;
 if event_time<=0 or event_time>extract(epoch from now())+300 then return jsonb_build_object('outcome','invalid');end if;
 body_hash_arg=encode(sha256(convert_to(raw,'UTF8')),'hex');
 select * into prior from public.payment_capture_events where workspace_id=w and event_ref=event_ref_arg;
 if found then return jsonb_build_object('outcome',case when prior.body_hash=body_hash_arg then 'duplicate' else 'conflict' end);end if;
 select * into p from public.payments where workspace_id=w and agency_id=cfg.agency_id and razorpay_order_id=order_ref and payment_mode='test' for update;
 if not found then return jsonb_build_object('outcome','conflict');end if;
 if p.amount_paise<>amount or p.order_hash<>private.stack_hash(jsonb_build_object('workspace',w,'lead',p.lead_id,'mode','test','input',p.order_input)) or exists(select 1 from public.payments q where q.razorpay_payment_id=provider_id and q.id<>p.id) then return jsonb_build_object('outcome','conflict');end if;
 if p.status='paid' then
 if p.razorpay_payment_id is distinct from provider_id then return jsonb_build_object('outcome','conflict');end if;
 insert into public.payment_capture_events(agency_id,workspace_id,event_ref,body_hash,payment_id,provider_payment_ref) values(cfg.agency_id,w,event_ref_arg,body_hash_arg,p.id,provider_id);
 return jsonb_build_object('outcome','duplicate');end if;
 if p.status<>'pending' then return jsonb_build_object('outcome','conflict');end if;
 select * into ld from public.leads where workspace_id=w and agency_id=cfg.agency_id and id=p.lead_id for update;
 if not found then return jsonb_build_object('outcome','conflict');end if;
 event_id_arg='test_purchase_'||p.id::text;
 intra=p.order_input->>'supplierState'=p.order_input->>'supplyState';
 invoice=jsonb_build_object('draftRef','TEST-'||p.id::text,'mode','TEST - NOT A TAX INVOICE','sellerLabel',p.order_input->>'sellerLabel','leadId',ld.id,'description',p.order_input->>'description','supplierState',p.order_input->>'supplierState','supplyState',p.order_input->>'supplyState','currency','INR','netPaise',p.amount_paise-p.gst_amount_paise,'gstBps',(p.order_input->>'gstBps')::integer,'gstPaise',p.gst_amount_paise,'cgstPaise',case when intra then p.gst_amount_paise/2 else 0 end,'sgstPaise',case when intra then p.gst_amount_paise-p.gst_amount_paise/2 else 0 end,'igstPaise',case when intra then 0 else p.gst_amount_paise end,'totalPaise',p.amount_paise,'captureAt',to_timestamp(event_time));
 receipt=jsonb_build_object('mode','TEST RECEIPT DRAFT - NOT SENT','orderRef',order_ref,'paymentRef',provider_id,'leadId',ld.id,'amountPaise',amount,'currency','INR','captureAt',to_timestamp(event_time));
 if p.order_input->>'analyticsConsentRef'='' or ld.unsubscribed_at is not null then blocked='Analytics consent missing or opt-out recorded';
 else
 ud=jsonb_strip_nulls(jsonb_build_object('em',case when ld.email is not null then jsonb_build_array(encode(sha256(convert_to(lower(btrim(ld.email)),'UTF8')),'hex')) end,'ph',case when ld.phone is not null then jsonb_build_array(encode(sha256(convert_to(regexp_replace(ld.phone,'[^0-9]','','g'),'UTF8')),'hex')) end,
 'fbp',case when ld.fbp~'^fb[.]1[.][0-9]{10,16}[.][0-9]{1,30}$' then ld.fbp end,'fbc',case when ld.fbc~'^fb[.]1[.][0-9]{10,16}[.][A-Za-z0-9_-]{1,250}$' then ld.fbc end));
 if not(ud ? 'em' or ud ? 'ph') then blocked='No normalized contact identifier';
 else capi=jsonb_build_object('event_name','Purchase','event_time',event_time,'event_id',event_id_arg,'action_source',case when p.order_input->>'checkoutKind'='checkout' then 'website' else 'other' end,'user_data',ud,'custom_data',jsonb_build_object('currency','INR','value',amount::numeric/100));end if;
 end if;
 h=private.stack_hash(jsonb_build_object('payment',p.id,'invoice',invoice,'receipt',receipt,'capi',capi,'blocked',blocked));
 -- Transaction includes CRM Won, verified payment, exit and all drafts; no external call.
 update public.payments set status='paid',razorpay_payment_id=provider_id,captured_at=to_timestamp(event_time),capi_event_id=event_id_arg where id=p.id;
 update public.leads set stage='won',crm_updated_at=now() where id=ld.id;
 ex=private.drip_exit_core(w,cfg.agency_id,ld.id,'razorpay','verified-capture:'||provider_id,'payment','payment',null);
 if ex->>'outcome' not in ('ok','duplicate') then raise exception 'atomic drip exit failed';end if;
 insert into public.payment_capture_events(agency_id,workspace_id,event_ref,body_hash,payment_id,provider_payment_ref) values(cfg.agency_id,w,event_ref_arg,body_hash_arg,p.id,provider_id);
 insert into public.payment_artifacts(agency_id,workspace_id,payment_id,invoice_draft,receipt_draft,capi_payload,capi_blocked_reason,payload_hash) values(cfg.agency_id,w,p.id,invoice,receipt,capi,blocked,h);
 insert into public.security_audit_events(agency_id,workspace_id,event_type,target_id,metadata) values(cfg.agency_id,w,'payment_test_capture_verified',p.id,jsonb_build_object('payload_hash',h,'external_delivery',false,'mode','test'));
 return jsonb_build_object('outcome','ok');
end;$$;
create function public.rehearse_test_payment(w uuid,p uuid,h text,checked boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid;actor uuid:=(select auth.uid());r public.payment_artifacts;ld public.leads;
begin
 if actor is null then raise exception 'authentication required';end if;
 select agency_id into a from public.workspace_members where workspace_id=w and user_id=actor and role='owner' for share;
 if not found then perform private.record_workspace_denial(w,'payment_owner');return null;end if;
 if checked is distinct from true then return jsonb_build_object('outcome','invalid');end if;
 perform 1 from public.workspaces where id=w and agency_id=a for update;
 select * into r from public.payment_artifacts where payment_id=p and workspace_id=w and agency_id=a for update;if not found then return null;end if;
 if r.rehearsal_state<>'pending' or r.payload_hash is distinct from h or r.payload_hash<>private.stack_hash(jsonb_build_object('payment',p,'invoice',r.invoice_draft,'receipt',r.receipt_draft,'capi',r.capi_payload,'blocked',r.capi_blocked_reason)) then return jsonb_build_object('outcome','conflict');end if;
 select l.* into ld from public.leads l join public.payments q on q.lead_id=l.id and q.workspace_id=l.workspace_id and q.agency_id=l.agency_id where q.id=p and q.workspace_id=w and q.payment_mode='test' and q.status='paid';
 if not found or (r.capi_payload is not null and ld.unsubscribed_at is not null) then return jsonb_build_object('outcome','blocked');end if;
 update public.payment_artifacts set rehearsal_state='simulated',reviewed_by=actor,reviewed_at=now() where id=r.id;
 insert into public.security_audit_events(agency_id,workspace_id,actor_id,event_type,target_id,metadata) values(a,w,actor,'payment_rehearsal_simulated',p,jsonb_build_object('payload_hash',h,'external_delivery',false,'capi_eligible',r.capi_payload is not null));
 return jsonb_build_object('outcome','ok');
end;$$;
create function public.list_test_payments(w uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r jsonb;
begin
 select jsonb_build_object('workspaceName',x.name,'role',x.role,
 'orders',coalesce((select jsonb_agg(to_jsonb(p)||jsonb_build_object('artifact',to_jsonb(a)) order by p.created_at desc,p.id) from (select * from public.payments where workspace_id=w and agency_id=x.agency_id and payment_mode='test' order by created_at desc,id limit 100)p left join public.payment_artifacts a on p.id=a.payment_id and a.workspace_id=w and a.agency_id=x.agency_id),'[]'::jsonb),
 'leads',coalesce((select jsonb_agg(to_jsonb(l) order by l.created_at desc,l.id) from (select id,email,phone,stage,created_at from public.leads where workspace_id=w and agency_id=x.agency_id order by created_at desc,id limit 200)l),'[]'::jsonb)) into r
 from public.list_my_workspaces() x where x.id=w and x.role in ('owner','admin','manager','editor');
 if r is null then perform private.record_workspace_denial(w,'payment_read');end if;return r;
end;$$;
revoke all on function private.payment_signature(bytea,text,text),private.payment_guard(),private.payment_artifact_guard(),private.payment_order_valid(jsonb) from public,anon,authenticated;
revoke all on function public.register_test_order(uuid,uuid,uuid,jsonb),public.reconcile_test_capture(uuid,text,text,text),public.rehearse_test_payment(uuid,uuid,text,boolean),public.list_test_payments(uuid) from public,anon,authenticated;
grant execute on function public.reconcile_test_capture(uuid,text,text,text) to anon,authenticated;
grant execute on function public.register_test_order(uuid,uuid,uuid,jsonb),public.rehearse_test_payment(uuid,uuid,text,boolean),public.list_test_payments(uuid) to authenticated;
commit;
