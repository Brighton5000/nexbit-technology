# NexBit AI Agency — Operations Dashboard Data Contract

## Purpose

Define the next development increment for the internal Agency HQ dashboard. The dashboard must distinguish the Agency Operating System from customer projects, including the separate Retail POS project.

## Security boundary

- Browser code must not query private engineering proposal, dispatch, or audit tables directly. These tables intentionally have RLS enabled without client policies.
- Add a read-only, admin-authenticated server action to the Orchestrator for dashboard summaries. Verify the Supabase JWT against the configured admin email before any service-role query.
- Use the service-role key only inside the Edge Function. Never return credentials, tokens, full proposal source, client contact details, or unrestricted audit payloads.
- Scope the default Agency HQ view to project ID `df4a43d0-4987-45d3-9eca-08d428a86b82`. Do not mix Retail POS metrics into Agency HQ totals.
- Treat the capability registry as configured capability metadata, not live agent health. A successful function response is not proof that an agent has executed a task.

## Read-only summary contract

Integrated action: `dashboard_summary` (read-only, admin-only).

Return only the minimum fields needed by the dashboard:

- Selected project identity and current plan status.
- Task totals grouped by `pending`, `in_progress`, `blocked`, `review`, and `completed`.
- Proposal totals grouped by status, scoped to the selected project’s approved repository/branch.
- Dispatch totals grouped by status, scoped to the selected project.
- A short recent audit feed containing timestamp, action, repository, branch, file path, and outcome. Omit proposal contents, secrets, personal data, and raw internal details.
- Agent registry entries with capability status and an explicit indicator that health has not been runtime-verified unless a separate health probe actually ran.

The endpoint must be read-only: no inserts, updates, dispatches, proposal generation, task status changes, GitHub writes, merges, or deployments.

## Current verified baseline (2027-01-02)

- Agency HQ has 12 plan tasks: 6 completed, 4 in progress, 2 pending, and 0 blocked/review.
- Agency HQ has no rows yet in `ai_engineer_proposals`, `ai_engineer_audit`, or `ai_task_dispatches`.
- Retail POS has its own mobile-engineer proposal and audit records. Those records must remain outside Agency HQ totals and must not be silently merged into this dashboard view.
- Existing dashboard KPI cards read project and task data available under the administrator’s browser session. Private proposal/dispatch/audit tables are not available to the browser by design.

## Acceptance criteria

1. Only the configured admin can call the summary action; missing, invalid, or non-admin sessions fail closed.
2. The default summary is scoped to the Agency HQ project ID and does not include customer project proposal/audit records.
3. All returned counts and recent audit rows are computed server-side from allowlisted tables and columns.
4. The action performs no writes and returns no proposal file contents or credentials.
5. Dashboard labels distinguish configured capability from live health, and distinguish pending proposal review from deployment approval.
6. Automated tests cover authentication failure, project scoping, output minimization, and read-only behavior.
7. This feature remains in development until CI and live runtime checks pass. The owner has approved proceeding toward deployment, but that approval does not waive test, security, or read-back verification gates.

## Release boundary

This document defines the operational contract. The summary service is deployed in Supabase as Orchestrator v7; the dashboard UI integration is being validated separately before publishing the website.


## Implementation draft (2027-01-02)

The shared summary implementation is stored at `supabase/functions/ai-orchestrator/agency-dashboard-summary.ts` and is called by `supabase/functions/ai-orchestrator/index.ts` through the `dashboard_summary` action. The draft adapter under `supabase/drafts/agency-dashboard-summary.ts` exercises the same summary implementation in automated tests. The deployed Supabase function remains version 6 until the release gates pass.

### Verified database relationship constraints

- `ai_task_dispatches` includes `project_id`, `proposal_id`, status, repository, target branch, file path, and timestamps.
- `ai_engineer_proposals` has no `project_id`; the summary therefore counts only proposal IDs referenced by dispatch rows whose `project_id` equals the fixed Agency HQ ID.
- `ai_engineer_audit` also has no `project_id`; recent audit entries are scoped through those same Agency HQ proposal IDs.
- The summary service returns only allowlisted columns. It does not return proposal contents, audit `details`, actor email, credentials, or raw dispatch response payloads.
- Dispatch rows are paginated in batches of 500; proposal and audit lookups use bounded batches of 100 proposal IDs. Recent audit candidates are globally sorted before the newest ten are returned, avoiding a silent 200-row dispatch cap.
- The Orchestrator authenticates the bearer token against Supabase Auth and checks the verified user email against the configured admin email before any service-key database query. It does not trust user-editable metadata.
- The Orchestrator prefers `SUPABASE_PUBLISHABLE_KEYS` and `SUPABASE_SECRET_KEYS` (default key entries), with legacy `ANON_KEY` / `SERVICE_ROLE_KEY` environment fallbacks for compatibility.
- The project ID is fixed server-side; callers cannot choose a customer project.

### Release status

The source integration is merged into `ai-engineer-v2` and deployed to Supabase as `ai-orchestrator` v7 (`verify_jwt=false`, with explicit in-handler JWT verification). Deployed source read-back matches both repository files exactly. The release CI passed Deno type-check, JWT/authorization tests, Agency HQ scope isolation, output minimization, read-only behavior, dashboard static checks, and deployment-readiness preflight. The live browser path has not yet been exercised with a signed-in admin session; no post-deploy requests were present in the Edge Function logs at the time of verification.


## Dashboard UI integration (2027-01-02)

- The Agency HQ page now includes a separate server-side summary panel and refresh action.
- It calls `ai-orchestrator` with action `dashboard_summary` after the signed-in admin session is checked.
- The panel displays Agency HQ plan, task, proposal, and dispatch totals, status breakdowns, and the latest ten scoped audit events.
- Audit fields are rendered through the dashboard HTML escaping helper.
- The panel explicitly states that customer projects are excluded and agent runtime health is not verified.
- Dashboard UI changes are merged into `ai-engineer-v2`; the full Agency Dashboard Checks workflow passed. The website itself has not been published from this development branch.
