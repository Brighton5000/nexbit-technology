-- NexBit AI Agency CRM Phase 1 foundation
-- Target Supabase project: wzstsslmnsghifyudsou
-- Branch: ai-engineer-v2
-- STATUS: PROPOSED MIGRATION. Do not apply to a live database without separate approval.
-- Scope: internal, admin-only CRM foundation. No public CRM access, outreach, payments, or deployment.

begin;

create table public.crm_organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 200),
  website text,
  country_code text check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  industry text check (industry is null or char_length(industry) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.crm_contacts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.crm_organizations(id) on delete set null,
  full_name text not null check (char_length(btrim(full_name)) between 1 and 200),
  email text check (email is null or char_length(email) <= 320),
  phone text check (phone is null or char_length(phone) <= 40),
  job_title text check (job_title is null or char_length(job_title) <= 120),
  preferred_language text check (preferred_language is null or char_length(preferred_language) <= 16),
  country_code text check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.crm_leads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.crm_organizations(id) on delete set null,
  primary_contact_id uuid references public.crm_contacts(id) on delete set null,
  source_request_id uuid references public.client_requests(id) on delete set null,
  lead_name text not null check (char_length(btrim(lead_name)) between 1 and 200),
  email text check (email is null or char_length(email) <= 320),
  phone text check (phone is null or char_length(phone) <= 40),
  country_code text check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  timezone text check (timezone is null or char_length(timezone) <= 64),
  preferred_language text check (preferred_language is null or char_length(preferred_language) <= 16),
  service_interest text not null check (char_length(btrim(service_interest)) between 1 and 120),
  source text not null default 'manual'
    check (source in ('manual', 'website', 'referral', 'social', 'partner', 'campaign', 'other')),
  stage text not null default 'new'
    check (stage in ('new', 'contacted', 'discovery_scheduled', 'discovery_completed',
                     'qualified', 'proposal_drafting', 'proposal_sent', 'negotiation',
                     'won', 'lost', 'nurture')),
  owner_user_id uuid references auth.users(id) on delete set null,
  estimated_value numeric(14,2) check (estimated_value is null or estimated_value >= 0),
  currency_code text check (currency_code is null or currency_code ~ '^[A-Z]{3}$'),
  next_follow_up_at timestamptz,
  notes text check (notes is null or char_length(notes) <= 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.crm_opportunities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.crm_leads(id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  service_type text not null check (char_length(btrim(service_type)) between 1 and 120),
  stage text not null default 'discovery'
    check (stage in ('discovery', 'qualified', 'proposal', 'negotiation', 'won', 'lost')),
  amount numeric(14,2) check (amount is null or amount >= 0),
  currency_code text check (currency_code is null or currency_code ~ '^[A-Z]{3}$'),
  expected_close_date date,
  probability smallint check (probability is null or probability between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint crm_opportunities_id_lead_unique unique (id, lead_id)
);

create table public.crm_activities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.crm_leads(id) on delete restrict,
  opportunity_id uuid,
  activity_type text not null
    check (activity_type in ('note', 'call', 'meeting', 'email', 'status_change', 'task')),
  subject text not null check (char_length(btrim(subject)) between 1 and 200),
  body text check (body is null or char_length(body) <= 10000),
  occurred_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint crm_activities_opportunity_lead_fk
    foreign key (opportunity_id, lead_id)
    references public.crm_opportunities(id, lead_id) on delete restrict
);

create table public.crm_followups (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.crm_leads(id) on delete restrict,
  opportunity_id uuid,
  assigned_to uuid references auth.users(id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  due_at timestamptz not null,
  status text not null default 'open' check (status in ('open', 'completed', 'cancelled')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint crm_followups_completion_consistency check (
    (status = 'completed' and completed_at is not null)
    or (status <> 'completed' and completed_at is null)
  ),
  constraint crm_followups_opportunity_lead_fk
    foreign key (opportunity_id, lead_id)
    references public.crm_opportunities(id, lead_id) on delete restrict
);

create index crm_leads_stage_followup_idx
  on public.crm_leads (stage, next_follow_up_at);
create index crm_leads_owner_stage_idx
  on public.crm_leads (owner_user_id, stage);
create unique index crm_leads_source_request_uidx
  on public.crm_leads (source_request_id)
  where source_request_id is not null;
create index crm_contacts_organization_idx
  on public.crm_contacts (organization_id);
create index crm_opportunities_lead_stage_idx
  on public.crm_opportunities (lead_id, stage);
create index crm_activities_lead_occurred_idx
  on public.crm_activities (lead_id, occurred_at desc);
create index crm_followups_assignee_status_due_idx
  on public.crm_followups (assigned_to, status, due_at);
create index crm_followups_lead_due_idx
  on public.crm_followups (lead_id, due_at);

-- Trigger helper is intentionally SECURITY INVOKER and contains no dynamic SQL.
create or replace function public.crm_phase1_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.crm_phase1_set_updated_at() from public, anon, authenticated;

create trigger crm_organizations_set_updated_at
before update on public.crm_organizations
for each row execute function public.crm_phase1_set_updated_at();

create trigger crm_contacts_set_updated_at
before update on public.crm_contacts
for each row execute function public.crm_phase1_set_updated_at();

create trigger crm_leads_set_updated_at
before update on public.crm_leads
for each row execute function public.crm_phase1_set_updated_at();

create trigger crm_opportunities_set_updated_at
before update on public.crm_opportunities
for each row execute function public.crm_phase1_set_updated_at();

create trigger crm_followups_set_updated_at
before update on public.crm_followups
for each row execute function public.crm_phase1_set_updated_at();

-- Default deny: CRM records are private. Only the current NexBit admin identity is
-- authorized in this initial phase. Do not use user-editable user_metadata for roles.
alter table public.crm_organizations enable row level security;
alter table public.crm_contacts enable row level security;
alter table public.crm_leads enable row level security;
alter table public.crm_opportunities enable row level security;
alter table public.crm_activities enable row level security;
alter table public.crm_followups enable row level security;

revoke all on table public.crm_organizations, public.crm_contacts, public.crm_leads,
  public.crm_opportunities, public.crm_activities, public.crm_followups
from public, anon, authenticated;

grant select, insert, update, delete on table public.crm_organizations,
  public.crm_contacts, public.crm_leads, public.crm_opportunities, public.crm_followups
to authenticated;
grant select, insert on table public.crm_activities to authenticated;

create policy crm_organizations_admin_select
on public.crm_organizations for select to authenticated
using (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com');

create policy crm_organizations_admin_insert
on public.crm_organizations for insert to authenticated
with check (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com');

create policy crm_organizations_admin_update
on public.crm_organizations for update to authenticated
using (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com')
with check (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com');

create policy crm_organizations_admin_delete
on public.crm_organizations for delete to authenticated
using (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com');

create policy crm_contacts_admin_select
on public.crm_contacts for select to authenticated
using (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com');

create policy crm_contacts_admin_insert
on public.crm_contacts for insert to authenticated
with check (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com');

create policy crm_contacts_admin_update
on public.crm_contacts for update to authenticated
using (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com')
with check (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com');

create policy crm_contacts_admin_delete
on public.crm_contacts for delete to authenticated
using (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com');

create policy crm_leads_admin_select
on public.crm_leads for select to authenticated
using (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com');

create policy crm_leads_admin_insert
on public.crm_leads for insert to authenticated
with check (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com');

create policy crm_leads_admin_update
on public.crm_leads for update to authenticated
using (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com')
with check (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com');

create policy crm_leads_admin_delete
on public.crm_leads for delete to authenticated
using (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com');

create policy crm_opportunities_admin_select
on public.crm_opportunities for select to authenticated
using (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com');

create policy crm_opportunities_admin_insert
on public.crm_opportunities for insert to authenticated
with check (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com');

create policy crm_opportunities_admin_update
on public.crm_opportunities for update to authenticated
using (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com')
with check (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com');

create policy crm_opportunities_admin_delete
on public.crm_opportunities for delete to authenticated
using (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com');

create policy crm_followups_admin_select
on public.crm_followups for select to authenticated
using (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com');

create policy crm_followups_admin_insert
on public.crm_followups for insert to authenticated
with check (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com');

create policy crm_followups_admin_update
on public.crm_followups for update to authenticated
using (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com')
with check (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com');

create policy crm_followups_admin_delete
on public.crm_followups for delete to authenticated
using (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com');

create policy crm_activities_admin_select
on public.crm_activities for select to authenticated
using (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com');

create policy crm_activities_admin_insert
on public.crm_activities for insert to authenticated
with check (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'shamteally03@gmail.com');

comment on table public.crm_organizations is
  'NexBit internal CRM organizations. Admin-only; not customer-project data.';
comment on table public.crm_contacts is
  'NexBit internal CRM contacts. Store only business contact data needed for sales.';
comment on table public.crm_leads is
  'NexBit internal sales leads. Public enquiries remain in client_requests until admin review.';
comment on table public.crm_opportunities is
  'NexBit internal sales opportunities. Currency amounts must be reported separately by currency.';
comment on table public.crm_activities is
  'Append-only CRM activity history. Corrections should be new activity records.';
comment on table public.crm_followups is
  'Internal CRM reminders only; this table does not send messages or trigger outreach.';

commit;
