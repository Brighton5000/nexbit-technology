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

Proposed action: `dashboard_summary`.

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
7. This feature remains in development until runtime tests pass and a human separately authorizes any deployment.

## Release boundary

This document defines a development contract only. It does not authorize deploying an Edge Function, merging the draft pull request, changing the default branch, or deploying the Agency dashboard.


## Implementation draft (2027-01-02)

A non-deployed Edge Function source draft is stored at `supabase/drafts/agency-dashboard-summary.ts`.
It is not wired into the active Orchestrator and does not change the deployed function.

### Verified database relationship constraints

- `ai_task_dispatches` includes `project_id`, `proposal_id`, status, repository, target branch, file path, and timestamps.
- `ai_engineer_proposals` has no `project_id`; the summary therefore counts only proposal IDs referenced by dispatch rows whose `project_id` equals the fixed Agency HQ ID.
- `ai_engineer_audit` also has no `project_id`; recent audit entries are scoped through those same Agency HQ proposal IDs.
- The draft returns only allowlisted columns. It does not return proposal contents, audit `details`, actor email, credentials, or raw dispatch response payloads.
- Dispatch rows are paginated in batches of 500; proposal and audit lookups use bounded batches of 100 proposal IDs. Recent audit candidates are globally sorted before the newest ten are returned, avoiding a silent 200-row dispatch cap.
- The draft authenticates the bearer token with Supabase Auth `getUser(token)` and checks the verified user's email against the configured admin email. It does not trust user-editable metadata.
- The draft prefers `SUPABASE_PUBLISHABLE_KEYS` and `SUPABASE_SECRET_KEYS` (default key entries), with legacy `ANON_KEY` / `SERVICE_ROLE_KEY` environment fallbacks for compatibility.
- The project ID is fixed server-side; callers cannot choose a customer project.

### Release status

The draft has static contract tests only. It has not been merged into the active `ai-orchestrator` Edge Function, deployed, or runtime-tested. Before deployment, add integration tests for invalid JWT, non-admin JWT, empty proposal/dispatch sets, Agency HQ vs Retail POS isolation, and read-only database behavior. Deployment still requires a separate explicit approval.
