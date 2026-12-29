-- Phase 0: tenant-scoped schema. No live services or seed data.
begin;
create schema if not exists extensions;
create extension if not exists vector with schema extensions;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;
create type public.workspace_role as enum ('owner','admin','manager','editor','client_viewer');
create table public.agencies (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(trim(name)) > 0),
 created_at timestamptz not null default now()
);
create table public.workspaces (
 id uuid primary key default gen_random_uuid(),
 agency_id uuid not null references public.agencies(id),
 name text not null check (length(trim(name)) > 0),
 theme jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now(),
 unique(agency_id,id)
);
create table public.workspace_members (
 agency_id uuid not null,
 workspace_id uuid not null,
 user_id uuid not null references auth.users(id),
 role public.workspace_role not null,
 created_at timestamptz not null default now(),
 primary key(workspace_id,user_id),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id)
);
create index workspace_members_user_idx on public.workspace_members(user_id,agency_id,workspace_id);
-- A restricted definer lookup avoids recursive membership RLS. No dynamic SQL.
create function private.workspace_role_for(a uuid,w uuid) returns public.workspace_role
language sql stable security definer set search_path = '' as $$
 select m.role from public.workspace_members m
 where m.agency_id=a and m.workspace_id=w and m.user_id=(select auth.uid());
$$;
create function private.can_read_agency(a uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.workspace_members m where m.agency_id=a and m.user_id=(select auth.uid()));
$$;
revoke all on function private.workspace_role_for(uuid,uuid) from public,anon,authenticated;
revoke all on function private.can_read_agency(uuid) from public,anon,authenticated;
grant execute on function private.workspace_role_for(uuid,uuid) to authenticated;
grant execute on function private.can_read_agency(uuid) to authenticated;
alter table public.agencies enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
revoke all on public.agencies,public.workspaces,public.workspace_members from anon,authenticated;
grant select on public.agencies,public.workspaces,public.workspace_members to authenticated;
create policy agencies_read on public.agencies for select to authenticated using (private.can_read_agency(id));
create policy workspaces_read on public.workspaces for select to authenticated using (private.workspace_role_for(agency_id,id) is not null);
create policy membership_read on public.workspace_members for select to authenticated using (
 user_id=(select auth.uid()) or private.workspace_role_for(agency_id,workspace_id) in ('owner','admin')
);
-- Membership and workspace creation intentionally require trusted server provisioning; no direct client write grants.

create table public.business_brain_docs (
 id uuid primary key default gen_random_uuid(),
 agency_id uuid not null, workspace_id uuid not null,
 created_at timestamptz not null default now(),
 unique(agency_id,workspace_id,id),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 organ text not null check (organ in ('brand_voice','offer','faq_objections','sop','market_intel')),
version integer not null check(version>0),
is_active boolean not null default false,
content_md text not null,
unique(agency_id,workspace_id,organ,version)
);
alter table public.business_brain_docs enable row level security;
revoke all on public.business_brain_docs from anon,authenticated;
grant select on public.business_brain_docs to authenticated;

create policy business_brain_docs_read on public.business_brain_docs for select to authenticated using (private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));

create table public.brain_chunks (
 id uuid primary key default gen_random_uuid(),
 agency_id uuid not null, workspace_id uuid not null,
 created_at timestamptz not null default now(),
 unique(agency_id,workspace_id,id),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 doc_id uuid not null,
chunk_index integer not null check(chunk_index>=0),
content text not null,
embedding extensions.vector(1536),
foreign key(agency_id,workspace_id,doc_id) references public.business_brain_docs(agency_id,workspace_id,id),
unique(agency_id,workspace_id,doc_id,chunk_index)
);
alter table public.brain_chunks enable row level security;
revoke all on public.brain_chunks from anon,authenticated;
grant select on public.brain_chunks to authenticated;

create policy brain_chunks_read on public.brain_chunks for select to authenticated using (private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));

create table public.skills_prompts (
 id uuid primary key default gen_random_uuid(),
 agency_id uuid not null, workspace_id uuid not null,
 created_at timestamptz not null default now(),
 unique(agency_id,workspace_id,id),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 name text not null, character text not null, context_template text not null, command text not null,
criteria text not null, check_rules text not null, category text not null check(category in ('content','ads','sales','research','ops')),
model_tier text not null check(model_tier in ('TIER_1_FRONTIER','TIER_2_WORKHORSE','TIER_3_FAST')), variables_json jsonb not null default '{}'
);
alter table public.skills_prompts enable row level security;
revoke all on public.skills_prompts from anon,authenticated;
grant select on public.skills_prompts to authenticated;

create policy skills_prompts_read on public.skills_prompts for select to authenticated using (private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));

grant insert(agency_id,workspace_id,name,character,context_template,command,criteria,check_rules,category,model_tier,variables_json), update(name,character,context_template,command,criteria,check_rules,category,model_tier,variables_json) on public.skills_prompts to authenticated;
create policy skills_prompts_insert on public.skills_prompts for insert to authenticated with check (private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));
create policy skills_prompts_update on public.skills_prompts for update to authenticated using (private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor')) with check (private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));

create table public.approval_queue (
 id uuid primary key default gen_random_uuid(),
 agency_id uuid not null, workspace_id uuid not null,
 created_at timestamptz not null default now(),
 unique(agency_id,workspace_id,id),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 action_type text not null, payload_json jsonb not null, diff_preview text not null,
payload_hash text not null check(payload_hash ~ '^[a-f0-9]{64}$'),
status text not null default 'pending' check(status in ('pending','approved','rejected','executed')),
requested_by uuid not null references auth.users(id), reviewed_by uuid references auth.users(id), reviewed_at timestamptz,
check((status='pending' and reviewed_by is null and reviewed_at is null) or
(status<>'pending' and reviewed_by is not null and reviewed_at is not null))
);
alter table public.approval_queue enable row level security;
revoke all on public.approval_queue from anon,authenticated;
grant select on public.approval_queue to authenticated;

create policy approval_queue_read on public.approval_queue for select to authenticated using (private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));

create table public.offers_funnels (
 id uuid primary key default gen_random_uuid(),
 agency_id uuid not null, workspace_id uuid not null,
 created_at timestamptz not null default now(),
 unique(agency_id,workspace_id,id),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 name text not null, stack_json jsonb not null default '{}', pricing_json jsonb not null default '{}',
path_blueprint jsonb not null default '{}', trust_sequence jsonb not null default '[]', compliance_score numeric check(compliance_score between 0 and 100)
);
alter table public.offers_funnels enable row level security;
revoke all on public.offers_funnels from anon,authenticated;
grant select on public.offers_funnels to authenticated;

create policy offers_funnels_read on public.offers_funnels for select to authenticated using (private.workspace_role_for(agency_id,workspace_id) is not null);

grant insert(agency_id,workspace_id,name,stack_json,pricing_json,path_blueprint,trust_sequence), update(name,stack_json,pricing_json,path_blueprint,trust_sequence) on public.offers_funnels to authenticated;
create policy offers_funnels_insert on public.offers_funnels for insert to authenticated with check (private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));
create policy offers_funnels_update on public.offers_funnels for update to authenticated using (private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor')) with check (private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));

create table public.landing_pages (
 id uuid primary key default gen_random_uuid(),
 agency_id uuid not null, workspace_id uuid not null,
 created_at timestamptz not null default now(),
 unique(agency_id,workspace_id,id),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 page_type text not null, html_code text not null default '', elementor_json jsonb, compliance_report_json jsonb,
published_url text, status text not null default 'draft' check(status in ('draft','review','approved','published','archived'))
);
alter table public.landing_pages enable row level security;
revoke all on public.landing_pages from anon,authenticated;
grant select on public.landing_pages to authenticated;

create policy landing_pages_read on public.landing_pages for select to authenticated using (private.workspace_role_for(agency_id,workspace_id) is not null);

create table public.unit_economics (
 id uuid primary key default gen_random_uuid(),
 agency_id uuid not null, workspace_id uuid not null,
 created_at timestamptz not null default now(),
 unique(agency_id,workspace_id,id),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 aov numeric(14,2) not null check(aov>=0), gross_margin_pct numeric not null check(gross_margin_pct between 0 and 100),
fulfillment_cost numeric(14,2) not null check(fulfillment_cost>=0), desired_profit numeric(14,2) not null check(desired_profit>=0),
close_rate_pct numeric not null check(close_rate_pct between 0 and 100), monthly_ad_spend numeric(14,2) not null check(monthly_ad_spend>=0),
mac numeric(14,2) check(mac>=0), breakeven_roas numeric, mer numeric, input_json jsonb not null default '{}'
);
alter table public.unit_economics enable row level security;
revoke all on public.unit_economics from anon,authenticated;
grant select on public.unit_economics to authenticated;

create policy unit_economics_read on public.unit_economics for select to authenticated using (private.workspace_role_for(agency_id,workspace_id) is not null);

create table public.ad_campaigns (
 id uuid primary key default gen_random_uuid(),
 agency_id uuid not null, workspace_id uuid not null,
 created_at timestamptz not null default now(),
 unique(agency_id,workspace_id,id),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 platform text not null check(platform in ('meta','google')), name text not null, external_id text, plan_json jsonb not null default '{}',
status text not null default 'draft' check(status in ('draft','review','approved','live','paused','archived'))
);
alter table public.ad_campaigns enable row level security;
revoke all on public.ad_campaigns from anon,authenticated;
grant select on public.ad_campaigns to authenticated;

create policy ad_campaigns_read on public.ad_campaigns for select to authenticated using (private.workspace_role_for(agency_id,workspace_id) is not null);

create table public.ad_metrics_daily (
 id uuid primary key default gen_random_uuid(),
 agency_id uuid not null, workspace_id uuid not null,
 created_at timestamptz not null default now(),
 unique(agency_id,workspace_id,id),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 campaign_id uuid not null, metric_date date not null,
spend numeric(14,2) not null check(spend>=0), impressions bigint check(impressions>=0), reach bigint check(reach>=0),
clicks bigint check(clicks>=0), lp_views bigint check(lp_views>=0), leads bigint check(leads>=0), purchases bigint check(purchases>=0),
revenue numeric(14,2) check(revenue>=0), three_second_views bigint check(three_second_views>=0), thruplays bigint check(thruplays>=0), frequency numeric check(frequency>=0),
foreign key(agency_id,workspace_id,campaign_id) references public.ad_campaigns(agency_id,workspace_id,id),
unique(agency_id,workspace_id,campaign_id,metric_date)
);
alter table public.ad_metrics_daily enable row level security;
revoke all on public.ad_metrics_daily from anon,authenticated;
grant select on public.ad_metrics_daily to authenticated;

create policy ad_metrics_daily_read on public.ad_metrics_daily for select to authenticated using (private.workspace_role_for(agency_id,workspace_id) is not null);

create table public.seo_geo_audits (
 id uuid primary key default gen_random_uuid(),
 agency_id uuid not null, workspace_id uuid not null,
 created_at timestamptz not null default now(),
 unique(agency_id,workspace_id,id),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 url text not null, pillar_scores jsonb not null default '{}', robots_bot_matrix jsonb not null default '{}',
no_js_check jsonb not null default '{}', report_json jsonb not null default '{}'
);
alter table public.seo_geo_audits enable row level security;
revoke all on public.seo_geo_audits from anon,authenticated;
grant select on public.seo_geo_audits to authenticated;

create policy seo_geo_audits_read on public.seo_geo_audits for select to authenticated using (private.workspace_role_for(agency_id,workspace_id) is not null);

create table public.ai_citation_runs (
 id uuid primary key default gen_random_uuid(),
 agency_id uuid not null, workspace_id uuid not null,
 created_at timestamptz not null default now(),
 unique(agency_id,workspace_id,id),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 run_date date not null, prompt_set jsonb not null default '[]', results jsonb not null default '[]'
);
alter table public.ai_citation_runs enable row level security;
revoke all on public.ai_citation_runs from anon,authenticated;
grant select on public.ai_citation_runs to authenticated;

create policy ai_citation_runs_read on public.ai_citation_runs for select to authenticated using (private.workspace_role_for(agency_id,workspace_id) is not null);

create table public.content_calendar (
 id uuid primary key default gen_random_uuid(),
 agency_id uuid not null, workspace_id uuid not null,
 created_at timestamptz not null default now(),
 unique(agency_id,workspace_id,id),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 mother_content_id uuid, asset_type text not null, script text not null, hook text not null,
status text not null default 'draft' check(status in ('draft','review','approved','scheduled','published')),
foreign key(agency_id,workspace_id,mother_content_id) references public.content_calendar(agency_id,workspace_id,id)
);
alter table public.content_calendar enable row level security;
revoke all on public.content_calendar from anon,authenticated;
grant select on public.content_calendar to authenticated;

create policy content_calendar_read on public.content_calendar for select to authenticated using (private.workspace_role_for(agency_id,workspace_id) is not null);

create table public.leads (
 id uuid primary key default gen_random_uuid(),
 agency_id uuid not null, workspace_id uuid not null,
 created_at timestamptz not null default now(),
 unique(agency_id,workspace_id,id),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 phone text check(phone is null or phone ~ '^\+91[6-9][0-9]{9}$'), email text,
utm_source text, utm_medium text, utm_campaign text, utm_content text, utm_term text, gclid text, fbp text, fbc text,
score text check(score in ('hot','warm','cold')), stage text not null default 'new',
opted_in_whatsapp boolean not null default false, opted_in_email boolean not null default false,
unsubscribed_at timestamptz, drip_status text not null default 'inactive',
check(phone is not null or email is not null)
);
alter table public.leads enable row level security;
revoke all on public.leads from anon,authenticated;
grant select on public.leads to authenticated;

create policy leads_read on public.leads for select to authenticated using (private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));

create table public.drip_sequences (
 id uuid primary key default gen_random_uuid(),
 agency_id uuid not null, workspace_id uuid not null,
 created_at timestamptz not null default now(),
 unique(agency_id,workspace_id,id),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 lead_id uuid not null, steps jsonb not null default '[]', status text not null default 'draft',
foreign key(agency_id,workspace_id,lead_id) references public.leads(agency_id,workspace_id,id)
);
alter table public.drip_sequences enable row level security;
revoke all on public.drip_sequences from anon,authenticated;
grant select on public.drip_sequences to authenticated;

create policy drip_sequences_read on public.drip_sequences for select to authenticated using (private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));

create table public.message_logs (
 id uuid primary key default gen_random_uuid(),
 agency_id uuid not null, workspace_id uuid not null,
 created_at timestamptz not null default now(),
 unique(agency_id,workspace_id,id),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 lead_id uuid not null, channel text not null check(channel in ('whatsapp','email','sms')),
template_name text, template_category text, dlt_template_id text, status text not null,
foreign key(agency_id,workspace_id,lead_id) references public.leads(agency_id,workspace_id,id)
);
alter table public.message_logs enable row level security;
revoke all on public.message_logs from anon,authenticated;
grant select on public.message_logs to authenticated;

create policy message_logs_read on public.message_logs for select to authenticated using (private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));

create table public.payments (
 id uuid primary key default gen_random_uuid(),
 agency_id uuid not null, workspace_id uuid not null,
 created_at timestamptz not null default now(),
 unique(agency_id,workspace_id,id),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 lead_id uuid, razorpay_order_id text not null, razorpay_payment_id text,
amount_paise bigint not null check(amount_paise>=0), gst_amount_paise bigint not null check(gst_amount_paise>=0 and gst_amount_paise<=amount_paise),
status text not null default 'pending' check(status in ('pending','paid','failed','refunded')), capi_event_id text, capi_sent_at timestamptz,
foreign key(agency_id,workspace_id,lead_id) references public.leads(agency_id,workspace_id,id),
unique(razorpay_order_id), unique(razorpay_payment_id), unique(capi_event_id)
);
alter table public.payments enable row level security;
revoke all on public.payments from anon,authenticated;
grant select on public.payments to authenticated;

create policy payments_read on public.payments for select to authenticated using (private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));

create table public.automation_error_logs (
 id uuid primary key default gen_random_uuid(),
 agency_id uuid not null, workspace_id uuid not null,
 created_at timestamptz not null default now(),
 unique(agency_id,workspace_id,id),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 workflow_name text not null, node_name text not null, error_message text not null, resolved_at timestamptz
);
alter table public.automation_error_logs enable row level security;
revoke all on public.automation_error_logs from anon,authenticated;
grant select on public.automation_error_logs to authenticated;

create policy automation_error_logs_read on public.automation_error_logs for select to authenticated using (private.workspace_role_for(agency_id,workspace_id) in ('owner','admin','manager','editor'));

create table public.security_audit_events (
 id uuid primary key default gen_random_uuid(),
 agency_id uuid not null, workspace_id uuid not null,
 created_at timestamptz not null default now(),
 unique(agency_id,workspace_id,id),
 foreign key(agency_id,workspace_id) references public.workspaces(agency_id,id),
 actor_id uuid references auth.users(id), event_type text not null, target_id uuid,
metadata jsonb not null default '{}'
);
alter table public.security_audit_events enable row level security;
revoke all on public.security_audit_events from anon,authenticated;
grant select on public.security_audit_events to authenticated;

create policy security_audit_events_read on public.security_audit_events for select to authenticated using (private.workspace_role_for(agency_id,workspace_id) in ('owner','admin'));

create unique index business_brain_active_unique on public.business_brain_docs(agency_id,workspace_id,organ) where is_active;
create unique index leads_phone_unique on public.leads(agency_id,workspace_id,phone) where phone is not null;
create unique index leads_email_unique on public.leads(agency_id,workspace_id,lower(email)) where email is not null;
create index brain_chunks_doc_idx on public.brain_chunks(agency_id,workspace_id,doc_id);
create index ad_metrics_campaign_idx on public.ad_metrics_daily(agency_id,workspace_id,campaign_id);
create index messages_lead_idx on public.message_logs(agency_id,workspace_id,lead_id);
create index drips_lead_idx on public.drip_sequences(agency_id,workspace_id,lead_id);
commit;
