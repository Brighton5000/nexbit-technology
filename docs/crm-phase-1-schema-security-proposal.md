# NexBit CRM — Phase 1 Schema & Security Proposal

Status: Design proposal only — NOT applied to Supabase.
Target: `Brighton5000/nexbit-technology`, branch `ai-engineer-v2`.
Backend: existing NexBit Supabase project `wzstsslmnsghifyudsou`.

## 1. Scope

Phase 1 establishes an internal lead and sales pipeline for NexBit AI Agency across Tanzania and international markets. It covers lead capture/review, organization and contact records, sales opportunities, activity history, and follow-up scheduling.

This phase does not implement automated outreach, email/SMS sending, payment collection, invoices, contracts, staff provisioning, or production deployment. No AI agent may send messages or make commercial commitments autonomously.

## 2. Existing data and boundaries

The existing public schema contains:
- `client_requests`: public prospect intake; anonymous users may INSERT a constrained `new` request. Admin can manage requests.
- `clients`: current client records, admin-only.
- `projects`: delivery projects, admin-only; includes `client_id` and `source_request_id`.
- `services`: service catalogue, admin-only.

Do not repurpose Retail POS tables or treat Agency HQ as a customer project. Do not duplicate the public request form or remove its existing protections. A converted request should be linked to a CRM lead and, only when the sale is won/approved for delivery, to the existing client/project records through a controlled conversion workflow.

## 3. Proposed Phase 1 entities

### `crm_organizations`
- `id uuid primary key default gen_random_uuid()`
- `name text not null`
- `website text null`
- `country_code text null` (ISO 3166-1 alpha-2)
- `industry text null`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

### `crm_contacts`
- `id uuid primary key default gen_random_uuid()`
- `organization_id uuid null references crm_organizations(id)`
- `full_name text not null`
- `email text null`
- `phone text null`
- `job_title text null`
- `preferred_language text null`
- `country_code text null`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

### `crm_leads`
- `id uuid primary key default gen_random_uuid()`
- `organization_id uuid null references crm_organizations(id)`
- `primary_contact_id uuid null references crm_contacts(id)`
- `source_request_id uuid null references client_requests(id)`
- `lead_name text not null`
- `email text null`, `phone text null`
- `country_code text null`, `timezone text null`, `preferred_language text null`
- `service_interest text not null`
- `source text not null default 'manual'`
- `stage text not null default 'new'`
- `owner_user_id uuid null references auth.users(id)`
- `estimated_value numeric(14,2) null`
- `currency_code text null` (ISO 4217; e.g. TZS, USD, EUR, GBP)
- `next_follow_up_at timestamptz null`
- `notes text null`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

Allowed stages: `new`, `contacted`, `discovery_scheduled`, `discovery_completed`, `qualified`, `proposal_drafting`, `proposal_sent`, `negotiation`, `won`, `lost`, `nurture`.
Stage changes must be validated; `lost` should require a loss reason before that field is introduced in the UI. A lead must not become a project merely because it is marked qualified or proposal sent.

### `crm_opportunities`
- `id uuid primary key default gen_random_uuid()`
- `lead_id uuid not null references crm_leads(id)`
- `title text not null`
- `service_type text not null`
- `stage text not null default 'discovery'`
- `amount numeric(14,2) null`
- `currency_code text null`
- `expected_close_date date null`
- `probability smallint null` (0–100)
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

A lead may have more than one opportunity. Do not sum different currencies into a single total; dashboards must group by currency unless a documented FX conversion rate and timestamp are available.

### `crm_activities`
- `id uuid primary key default gen_random_uuid()`
- `lead_id uuid not null references crm_leads(id)`
- `opportunity_id uuid null references crm_opportunities(id)`
- `activity_type text not null` (note, call, meeting, email, status_change, task)
- `subject text not null`
- `body text null`
- `occurred_at timestamptz not null default now()`
- `created_by uuid null references auth.users(id)`
- `created_at timestamptz not null default now()`

Activities are an audit-friendly history. Editing/deleting activity history should be restricted; corrections should preferably be appended as a new note.

### `crm_followups`
- `id uuid primary key default gen_random_uuid()`
- `lead_id uuid not null references crm_leads(id)`
- `opportunity_id uuid null references crm_opportunities(id)`
- `assigned_to uuid null references auth.users(id)`
- `title text not null`
- `due_at timestamptz not null`
- `status text not null default 'open'` (open, completed, cancelled)
- `completed_at timestamptz null`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

Follow-ups in this phase are reminders inside the CRM only. No outbound message is sent automatically.

## 4. Intake and conversion

1. A public enquiry continues to enter through `client_requests` with the existing anonymous INSERT policy.
2. An authenticated admin reviews the request and creates or links a `crm_leads` record using `source_request_id`.
3. Duplicate checks should compare normalized email/phone and organization name, but never silently merge records.
4. Sales activities and follow-ups are recorded against the lead.
5. After a signed commercial decision and explicit admin action, conversion can create/link a `clients` record and a delivery `projects` record. The conversion must be idempotent and preserve source IDs.
6. A lead marked `won` does not itself authorize project creation, payment capture, or deployment.

## 5. Security and access model

Initial Phase 1 release remains admin-only, matching the current known authorization model. Enable RLS on every new table. Do not grant `anon` access to CRM tables. Revoke direct table privileges from `anon`; authenticated access must be limited by explicit admin authorization, not merely by the authenticated role.

Before introducing sales/finance/project-manager roles, implement and review a trusted role mapping stored outside user-editable `user_metadata` (for example, protected app metadata or a private membership table with a carefully reviewed authorization function). Do not trust a role supplied by the browser. Keep payment verification and refunds out of this phase.

Do not store card numbers, CVV, bank passwords, mobile-money PINs, API secrets, or identity documents in CRM notes. Minimize personal data and restrict exports.

## 6. Indexes and integrity

Proposed indexes:
- `crm_leads(stage, next_follow_up_at)`
- `crm_leads(owner_user_id, stage)`
- `crm_leads(source_request_id)` with a partial unique index where not null, if one request must map to at most one lead
- `crm_contacts(organization_id)`
- `crm_opportunities(lead_id, stage)`
- `crm_activities(lead_id, occurred_at desc)`
- `crm_followups(assigned_to, status, due_at)`
- `crm_followups(lead_id, due_at)`

Add CHECK constraints for stage/status values, country/currency code formats, non-negative opportunity values, probability range, and sensible text length limits. Use foreign keys with deliberate delete behavior; prefer RESTRICT or SET NULL over cascading deletion of sales history.

## 7. Required tests before schema application

- New CRM tables have RLS enabled and no anonymous read/write path.
- Unauthenticated and non-admin users cannot read CRM contacts, leads, opportunities, activities, or follow-ups.
- Admin can create/read/update permitted CRM records.
- A public user can still submit a valid `client_requests` row but cannot read the request list or CRM records.
- Invalid stage/status/currency/probability/value inputs are rejected.
- Duplicate source-request linking is prevented.
- Multi-currency reporting never adds TZS to USD/EUR/GBP without an explicit FX record.
- Lead-to-client/project conversion is idempotent and preserves `source_request_id`.
- Agency HQ and Retail POS records remain separate.
- No outreach, payment, contract, or deployment action is triggered by CRM stage changes.

## 8. Implementation sequence

1. Review this proposal and approve the schema design.
2. Prepare a migration file on the development branch; inspect it line-by-line.
3. Apply schema only to the intended Supabase project after a separate explicit approval.
4. Verify constraints, RLS, grants, and advisors; run SQL security tests.
5. Build CRM UI against the approved schema, initially admin-only.
6. Add role-based staff access only after the role model is independently reviewed.
7. Keep production deployment behind a separate explicit approval gate.

## 9. Current decision

This document is a proposal. No CRM table, policy, index, trigger, function, or dashboard feature is created by this document. No production or public deployment is authorized.
