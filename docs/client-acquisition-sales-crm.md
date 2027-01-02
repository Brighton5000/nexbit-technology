# NexBit AI Agency — Client Acquisition & Sales CRM Plan

## Decision baseline
- Market: Tanzania and international markets in parallel.
- Services: full-service agency across AI agents and automation, web/mobile/software systems, cybersecurity, and IT consulting/integration.
- One CRM, with country, currency, language, payment rail, contract, and compliance fields varying by client.
- Internal Agency HQ capability only; separate from PataMakazi and Retail POS.

## Business workflow
1. Lead capture: website inquiry, referral, social media, direct outreach, marketplace, event, or partner.
2. Qualification: person/company, country, business need, service category, budget range, decision-maker, urgency, fit, and next action.
3. Discovery: calls/meetings, problem statement, scope assumptions, risks, success measures, and integrations. Never store passwords, API keys, card data, or credentials in CRM notes.
4. Opportunity: service lines, estimated value and currency, probability, expected close date, owner, and stage.
5. Proposal and quotation: versioned proposal and itemized quote, deliverables, exclusions, milestones, timeline, validity, payment schedule, currency, and applicable tax/fees.
6. Approval and contract: internal approval before binding terms; record signature evidence/reference, dates, and governing terms. Store signed documents in controlled storage.
7. Payment and handoff: invoice, due date, payment method, amount/currency, provider reference, proof reference, verification status, and reconciliation. Payment counts as received only after verification against provider/bank records.
8. Delivery and retention: link won opportunity to a client and project; track onboarding, milestones, support, renewal, satisfaction, referrals, and follow-ups.

## Pipeline stages
New → Contacted → Discovery scheduled → Discovery completed → Qualified → Proposal drafting → Proposal sent → Negotiation → Won / Lost / Nurture.

A proposal sent is not a paying client. An opportunity marked Won is not proof of payment. Track payment separately. Record lost reasons and next follow-up dates where relevant.

## Service catalogue
Manage service entries rather than relying only on free-text labels:
- AI agents, chatbots, and workflow automation
- Websites, portals, and e-commerce
- Android/iOS and cross-platform mobile applications
- Business systems, dashboards, integrations, and custom software
- Cybersecurity assessment, hardening, monitoring, and staff awareness
- IT consulting, cloud setup, data, and technical support

Each service should define description, delivery model (fixed scope, milestone-based, hourly/day rate, or recurring retainer), availability, and discovery questions. Do not promise regulated certifications or guaranteed security outcomes without the capability and evidence.

## Tanzania and international commercial model
Capture client country, billing country, timezone, preferred language, and contact channel. Capture quote/invoice currency (such as TZS, USD, EUR, GBP) and actual received currency separately. Store amounts as integer minor units plus ISO currency code; preserve original transaction currency and store an exchange-rate value/timestamp only when conversion is required.

Payment method categories: mobile money, bank transfer, card/PSP, or other approved method. Record provider, transaction reference, settlement status, fees, and reconciliation timestamp. Tax/VAT/WHT and invoice requirements must be reviewed, not assumed; confirm cross-border obligations with a qualified accountant or tax professional.

Initially, payments can be recorded and manually reconciled by an authorized admin. Integrate a payment provider only after checking country coverage, merchant eligibility, settlement currencies, fees, chargebacks/refunds, and compliance. Never store full card numbers, CVV, banking passwords, or wallet PINs.

## Data model direction
Reuse existing public tables clients, client_requests, projects, and services where their purpose fits. Do not repurpose POS tables or mix customer projects with Agency HQ internal projects.

Proposed CRM entities (design first; no schema changes in this plan):
- crm_leads: prospect identity, organization, country, source, owner, stage, contact preference, qualification, and next follow-up.
- crm_organizations: business account, legal/business name, website, country, industry, and billing profile.
- crm_contacts: people linked to an organization or lead, role/title, preferred channel, and contact details.
- crm_opportunities: qualified deals, service scope, estimated value/currency, probability, stage, close date, and linked lead/client.
- crm_activities: calls, meetings, emails, messages, tasks, outcomes, due dates, and actor.
- crm_proposals: versioned proposal metadata, document reference, approval and sent status.
- crm_quotes and crm_quote_items: priced deliverables, quantities, unit prices, currency, discounts, tax/fee lines, validity, and totals.
- crm_contracts: agreement metadata, approval/signature status, dates, and secure document reference.
- crm_invoices: invoice number, client, currency, totals, issue/due dates, status, and linked opportunity/project.
- crm_payments: receipts/attempts, method, provider reference, amount/currency, verification/reconciliation status, fees, refund/chargeback state.
- crm_campaigns and crm_lead_sources: outreach attribution and conversion reporting.
- crm_followups: reminders and next-action queue with ownership and due dates.

Prefer normalized relationships and foreign keys. Audit stage changes, quote approvals, contract status, payment verification, and edits to commercial values. Add unique constraints for invoice/quote numbers and provider transaction references where appropriate. Archive operational records rather than casually deleting financial/audit history.

## Access and security
- CRM is internal and staff/admin-only; no anonymous access to lead, client, quote, contract, invoice, or payment data.
- Enforce RLS on exposed tables and least-privilege role policies. Validate authorization server-side for privileged actions.
- Keep service-role credentials only in trusted server-side Edge Functions.
- Separate administrator, sales, finance, delivery/project manager, and read-only reviewer roles. Payment verification, refunds, and reconciliation are finance-only; commercial approvals require explicit permission.
- Minimize personal data, record contact preferences/consent where required, and define retention/deletion rules consistent with applicable law.
- Log access and material changes without copying secrets or unnecessary personal details.
- Website intake must use a validated, rate-limited server endpoint with spam protection; never expose private CRM tables directly to public forms.

## Dashboard and KPIs
Show leads by source, country/market, service family, and stage; new leads and overdue follow-ups; discovery meetings; proposals sent; open opportunities; win rate; average sales cycle; proposal-to-win conversion; lost reasons; pipeline value by currency; invoiced, paid, overdue, and unverified payment totals by currency; revenue by service/market/month; active clients, renewals, and recurring revenue.

Do not sum unlike currencies without a clearly labelled conversion basis. Pipeline value is not revenue; an invoice is not a payment; an unverified payment is not received revenue.

## Delivery phases
### Phase 1 — CRM foundation
Confirm data ownership and staff roles; add lead, organization/contact, opportunity, activity, and follow-up workflows; create service catalogue; build lead and pipeline views. Internal/admin-only.

### Phase 2 — Proposals and commercial controls
Add proposal/quote versioning, approvals, contract metadata, document storage controls, and quote-to-project handoff. Test auditability and access boundaries.

### Phase 3 — Finance tracking
Add invoices, payment records, manual verification/reconciliation, multi-currency reporting, refunds/chargebacks, and finance permissions. No live payment collection until provider onboarding and compliance checks are complete.

### Phase 4 — Acquisition and automation
Add website lead intake, email/WhatsApp workflows where consent and provider terms allow, campaign attribution, scheduled follow-ups, and sales reporting. AI may draft summaries/proposals, but a human approves prices, legal terms, and outbound commitments.

### Phase 5 — International readiness
Validate localized proposal/invoice templates, timezone handling, currency conversions, tax treatment, privacy/retention, dispute handling, and provider settlement coverage for target countries.

## Acceptance criteria before production use
1. Lead-to-client-to-project relationships work without mixing Agency HQ and customer projects.
2. Role tests prove sales staff cannot verify payments or change finance-only fields without permission.
3. RLS tests cover anonymous, authenticated non-admin, sales, finance, and administrator access.
4. Currency tests prove TZS, USD, EUR, and GBP amounts are never silently added or converted.
5. Quote totals, invoice totals, payment allocations, partial payments, refunds, and overdue calculations are tested.
6. Critical commercial actions create audit events.
7. Website intake is rate-limited, validated, and protected against spam and injection.
8. No live payment provider, production deployment, or public customer access without separate review and explicit approval.

## Current-state note
The database already has client_requests, clients, projects, and services, each with RLS enabled; their current columns are relatively minimal. Extend deliberately rather than overloading client_requests or storing financial records in free-text fields. Before schema work, inspect existing RLS policies, constraints, and row ownership, then prepare a migration proposal and tests.

This document is a design contract only. It does not create tables, change policies, connect payment providers, or deploy anything.
