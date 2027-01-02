# NexBit AI Agency Operating System — Project Architecture

## Current repository layout

The development branch is `ai-engineer-v2`. The current application is a static web interface backed by Supabase and protected by row-level security.

```text
nexbit-technology/
├── index.html                 # Public company website
├── admin.html                 # Admin authentication entry
├── dashboard.html             # Internal Agency HQ dashboard
├── crm.html                   # Internal client acquisition CRM
├── assets/
│   ├── nexbit-logo.svg        # Primary horizontal company logo
│   └── nexbit-mark.svg        # Compact brand mark and favicon
├── docs/                      # Product, architecture, security and operations docs
├── scripts/                   # Static verifiers and release preflight
├── tests/                     # Automated contract tests
├── supabase/
│   ├── functions/             # Server-side Edge Functions
│   ├── migrations/            # Versioned database changes
│   └── tests/                 # Read-only database/catalog checks
└── .github/workflows/         # CI and validation workflows
```

## Responsibility boundaries

- Public website: public company information and service discovery only.
- Admin entry: authentication and session entry point.
- Agency HQ dashboard: internal projects, plans, agents, orchestration, QA and operations.
- CRM: organizations, contacts, leads, opportunities, activities and follow-ups.
- Supabase database: durable business data, constraints and row-level security.
- Edge Functions: privileged server-side operations; service-role credentials must never enter browser code.
- Scripts and tests: repeatable validation, evidence collection and release checks.
- Documentation: product decisions, architecture, security and operating procedures.

Agency HQ is an internal product and must remain separate from customer deliverables such as PataMakazi and NexBit Retail POS.

## Modularization standard

The current HTML entry points remain at repository root because the existing static hosting source has not yet been conclusively verified. Do not move or rename them until the actual hosting configuration is known.

As the UI matures, shared code should be extracted into the following structure in a reviewed migration:

```text
assets/
├── brand/
│   ├── nexbit-logo.svg
│   └── nexbit-mark.svg
├── css/
│   ├── tokens.css
│   ├── components.css
│   └── layouts.css
└── js/
    ├── supabase-client.js
    ├── auth-guard.js
    ├── dashboard/
    └── crm/
```

The existing logo files may be moved into `assets/brand/` only as part of a coordinated update to every reference and CI check. Until then, their current paths are canonical.

## Engineering rules

1. Keep public pages separate from authenticated internal tools.
2. Keep customer projects separate from Agency HQ.
3. Keep browser code limited to publishable Supabase credentials and user-scoped requests.
4. Enforce authorization in Supabase RLS and server-side Edge Functions, not only in the UI.
5. Keep CRM activities append-only and do not enable automated outreach without an explicit product decision.
6. Use versioned SQL migrations; review and validate database changes before production application.
7. Add static checks and automated tests whenever a new module or workflow is introduced.
8. Record test evidence and distinguish static checks from authenticated browser/runtime tests.
9. Do not merge or deploy solely because CI passes. Production release requires the founder's explicit approval and a verified protected hosting target.
10. Preserve mobile responsiveness and accessibility as release requirements.

## Current known release boundary

The current branch is development-only. The exact production publishing source and protected reviewer gate have not been verified. No claim of production deployment or full authenticated browser testing should be made until those checks are completed.
