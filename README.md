# nexbit-technology

Official website for NexBit Technology

## NexBit AI Software Engineer Guidelines & Improvements

### 1. Safety & Sandboxing
- **Least Privilege Execution**: Run automated agent tasks with minimal required permissions and avoid direct push permissions to protected branches.
- **Secret Protection**: Implement pre-commit scans (e.g., Gitleaks) to prevent accidental commit of tokens, API keys, or private environment variables.
- **Safe Fallbacks**: Ensure tasks with missing context fail closed (`can_implement: false`) rather than guessing.
- **Secure File Handling & Path Validation**: Enforce strict path canonicalization and validation to prevent path traversal vulnerabilities when reading or writing repository files.

### 2. Reliability & Quality Assurance
- **Deterministic Environments**: Pin runtime environments and dependency versions across CI workflows to avoid drift.
- **Automated Verification**: Enforce standard linting, static typing, and automated unit testing pipelines before any proposal review.
- **Review Verification**: Require machine-verifiable checklists (`checks_to_run`) and clear risk statements for each automated change proposal.
- **GitHub API Error Handling & Retry Logic**: Implement exponential backoff and rate-limit awareness for all GitHub API interactions to handle transient network and service issues gracefully.
- **Gemini API Reliability & Timeout Handling**: Set explicit timeouts, fallback strategies, and robust error handling for calls to the Gemini API to maintain agent responsiveness.

### 3. Maintainability & Operability
- **Scoped PRs**: Keep changes modular and focused to simplify human code review and rollback.
- **Non-Production Isolation**: Keep internal AI tooling, tests, and task definitions isolated from production customer-facing assets.
- **Clear Documentation**: Maintain up-to-date documentation on repository architecture, conventions, and agent interfaces.
- **Clear Error Messages & System Logging**: Ensure all agent exceptions produce actionable error messages and structured logs for easier debugging and auditing.

## AI Software Engineer v9 — Server-Side Approval Design

This section defines the required security work before the next production deployment. It is a design record, not a claim that these controls are already implemented.

### Approval must be enforced by the server
- Proposal generation creates a unique proposal record with the authenticated admin user ID, repository, fixed development branch, allowlisted file path, original Git blob SHA, proposed-content SHA-256 digest, creation time, and expiry time.
- The complete proposed content is stored server-side. The browser receives only a proposal identifier and review data; it cannot replace the stored content during approval.
- Applying a proposal requires the same authenticated admin, a valid unexpired proposal identifier, and an explicit approval action. The server retrieves the stored content and verifies its digest before writing.
- Proposal states are one-way: pending, applying, applied, rejected, expired, or failed. The explicit admin apply action claims a pending proposal before writing; repeated apply requests must not create duplicate commits.
- The server re-reads the target file immediately before applying and rejects the change if its Git blob SHA no longer matches the recorded original SHA.

### Audit and access controls
- Record proposal creation, approval, rejection, apply attempt, apply result, actor user ID, timestamps, repository, branch, path, original SHA, proposed digest, and resulting commit SHA.
- Never store access tokens, API keys, session JWTs, or full secrets in proposal or audit records.
- Enable Row Level Security on proposal and audit tables. Deny public and ordinary authenticated access; expose records only through narrowly scoped server-side operations after verifying the admin identity.
- Keep the repository, development branch, and exact file allowlist fixed server-side. Do not accept a client-supplied repository or branch.
- Keep main and production deployments outside the AI Engineer write path.

### External API reliability
- Apply explicit timeouts to GitHub identity, file-read, and file-write requests.
- Retry only transient failures (rate limits, server errors, and transport timeouts) with bounded exponential backoff and Retry-After handling. Do not retry authorization failures, invalid paths, stale SHA conflicts, or validation errors.
- Return safe, actionable error messages to the dashboard while keeping provider response details in structured server logs. Never log credentials or full authorization headers.

### Validation and release gates
- Validate proposal schema, content type, file size, path allowlist, and SHA-256 digest on the server.
- Add automated tests for unauthenticated access, non-admin access, path traversal, altered client content, expired proposals, replayed approvals, stale Git SHA, transient GitHub failures, and successful apply to the development branch.
- Verify that a proposal cannot change any file other than its recorded allowlisted path and cannot target main.
- Deploy only after database policies, Edge Function tests, dashboard integration tests, and rollback instructions have been reviewed.


## NexBit AI Agency Operating System — Initial Control Plane

The internal Agency HQ is tracked as a separate NexBit-owned project. It is not the retail POS project and must not inherit requirements from client products.

### Current backend services
- `clever-function`: customer intake and support assistant.
- `project-agent`: creates project-specific engineering plans; it must derive scope from the selected project record and linked request.
- `ai-software-engineer`: restricted proposal and approved development-branch changes for this repository.
- `ai-mobile-engineer`: separate restricted mobile-engineering workflow for the retail app repository.
- `ai-orchestrator` v6: admin-authenticated multi-project health, project listing and read-only plan preview.
- `ai-task-dispatch` v3: admin-authenticated, allowlisted Agency HQ proposal dispatch with an idempotency record; currently enabled for the Agency operations dashboard task and never applies or deploys code.
- `ai-quality-gate` v5: admin-authenticated static pre-review of stored software/mobile proposals for scope, expiry, content integrity and selected secret/risky-code patterns; supports modern Supabase publishable/secret keys with legacy fallback.

### Agency task dispatch — limited pilot

- The `ai-task-dispatch` Edge Function resolves task, plan, and project from server-side database records. The browser cannot supply task descriptions, repository, branch, or file path.
- The current pilot allowlist contains only the Agency HQ task `Add agency operations dashboard data`, mapped to `dashboard.html` in `Brighton5000/nexbit-technology` / `ai-engineer-v2`.
- Each dispatch requires an authenticated admin session and a unique request UUID. A database record is claimed before the engineer is called; a partial unique index permits only one active dispatch per task, and uncertain outcomes remain locked to prevent accidental duplicate proposals.
- A pending proposal for the same Agency file blocks another automated dispatch until it is reviewed, applied, rejected, or expires.
- The dashboard exposes a **Generate Agency Proposal** action for that task. The proposal is displayed in the existing Software Engineer review panel and receives the existing static Quality Gate pre-review.
- Dispatch does not change task status, commit code, run tests, merge, or deploy. The task remains open until implementation and test evidence are independently verified.
- The dispatch table has RLS enabled and no `anon` or `authenticated` table grants; its records are accessed by the server-side service role only.

**Verification status:** Edge Function v2 is deployed and the database schema is confirmed. Dashboard integration is committed to the development branch. An authenticated end-to-end runtime test has not yet been run.

### Orchestration and release boundaries
- The Orchestrator does not claim to dispatch or complete tasks unless a verified execution agent is connected.
- The Quality Gate is a static pre-review only. It does not compile code, run tests, approve proposals or apply changes.
- Engineering writes remain restricted to their configured development repository and branch.
- Main/production deployment is not enabled through the AI Orchestrator.
- Production release requires a separately implemented and verified QA process, rollback plan and explicit administrator approval.
- Never put Supabase service-role keys, provider API keys or GitHub tokens in browser or mobile code.

### Next engineering work
1. Implement and test the safe task-dispatch contract defined below.
2. Runtime-test the Orchestrator and Quality Gate using an authenticated admin session.
3. Add automated test/build evidence collection and independent security checks.
4. Add deployment readiness and approval controls without enabling automatic production deployment.
5. Validate the full workflow from customer intake to release-readiness reporting.


### Safe engineering task-dispatch contract — specification

This is the required contract for the next Orchestrator implementation. It is not yet an enabled dispatch endpoint.

1. **Trusted project selection:** resolve the task through its plan and project in the database. Never trust a project ID, service type, repository, or branch supplied only by the browser.
2. **Agent routing:** route only when the database project ID, service type, task phase, and configured repository scope all match an explicit server-side rule. Unknown combinations fail closed with `not_configured_for_this_project`.
3. **Current supported scope:** Agency HQ may use AI Software Engineer only for the Agency repository `Brighton5000/nexbit-technology`, branch `ai-engineer-v2`, and its server-side file allowlist. Retail POS may use AI Mobile Engineer only for `Brighton5000/nexbit-retail-management`, branch `ai-mobile-engineer-v1`, and its own allowlist. These scopes must never be interchangeable.
4. **Task payload:** pass the database task ID, title, description, phase, priority, plan ID, and project ID. The receiving engineer independently validates the admin session and its own repository/branch/path allowlist.
5. **Proposal-only dispatch:** dispatch may request a proposal, but it must not apply code, merge a branch, deploy, or mark a task completed. Proposal creation is not proof of implementation or test success.
6. **Idempotency:** require a stable dispatch request ID and persist the relationship between task, agent, proposal, and request ID. Repeated requests with the same ID must return the existing dispatch result rather than creating duplicate proposals.
7. **State integrity:** task state changes must be separate, audited operations. Only verified evidence may move a task to a completed state; an agent response or proposal alone is insufficient.
8. **Audit trail:** record actor, task, project, plan, agent, repository, branch, proposal ID, dispatch request ID, timestamps, and outcome. Exclude JWTs, API keys, GitHub tokens, and other secrets.
9. **Failure handling:** invalid ownership, unsupported phase, missing scope, expired session, unavailable agent, duplicate request, or provider failure must fail closed and leave task status unchanged.
10. **Approval boundary:** the existing explicit proposal-apply action remains separate. Production release requires a later independent readiness gate and a fresh explicit administrator approval.

**Implementation status:** specification recorded; no dispatch endpoint, task write, proposal generation, repository write, or deployment was performed by this documentation change.

## Runway Dev — Client Design Image Generation

The Client Design Studio can submit image-generation jobs through the Supabase Edge Function `generate-design-image`. The function keeps the Runway API credential server-side and checks the signed-in NexBit administrator before accepting generation or polling requests.

### Configuration
- Supabase project: `wzstsslmnsghifyudsou`.
- Edge Function: `generate-design-image` (currently deployed and active).
- Required Supabase Edge Function secret: `RUNWAY_API_SECRET`.
- Runway API credentials must never be committed to this repository, added to browser code, or included in issue/PR descriptions.
- The browser calls the Supabase function; it does not call Runway directly.
- Allowed image ratios are validated server-side. Generation is limited to five requests per admin per hour.

### Usage and cost controls
- Runway image generation requires available Runway credits and may incur provider charges.
- Do not trigger a generation request until the administrator has confirmed that credits are available and wishes to spend them.
- Prompt building and design-brief review can be used without calling Runway.
- Generated images are previews only. An administrator must review the result, save it as a design concept, and explicitly share it with a client. Generation does not automatically approve or publish a design.

### Current verification boundary
- Edge Function source is version-controlled at `supabase/functions/generate-design-image/index.ts`.
- The deployed Edge Function is active. This does not prove that the Runway secret is valid or that a paid generation request succeeds.
- A live generation test has not been performed because Runway credits are not currently available.
- Preview/production deployment of the latest website commit has not been confirmed. Do not represent the new UI text as live until the preview is independently checked.


## Client Project Progress Portal

The client portal now has a project-progress section backed by three read-only database views:
- `client_project_progress` — project name, service, status, dates and milestone/task completion totals.
- `client_project_milestones` — client-facing milestone names, descriptions, status and due/completion dates.
- `client_project_tasks` — only tasks explicitly marked client-visible by a NexBit administrator.

### Access and privacy
- Views require an authenticated session and match the signed-in JWT email to the email on the linked CRM client record.
- Views use PostgreSQL `security_barrier`; only the `authenticated` role has SELECT access. `anon` and `public` have no access.
- The views return an explicit allowlist of client-facing fields. They do not expose budgets, design preferences, internal agent keys, staff assignments, private completion notes, or internal execution events.
- `project_tasks.is_client_visible` defaults to `false`. Admins must explicitly opt each task into client visibility from Project Execution.
- Milestones are treated as client-facing delivery checkpoints. Do not place internal-only notes in milestone titles or descriptions.

### Verification boundary
- Database views, grants, security-barrier options and the default-false visibility column have been verified.
- A live client-account read and cross-client isolation test have not yet been performed.
- Cloudflare Preview deployment has not been verified. The development branch is not production.


## AI Agent Dispatch Center

- The active `ai-task-dispatch` Edge Function is version 8 and validates the signed-in admin session server-side.
- The function supports a read-only Agency HQ dispatch-data action and a proposal-only dispatch action.
- The server-side allowlist currently permits one Agency HQ task, one engineer, one repository, one development branch, and one exact file path. Do not broaden it without reviewing the agent's own allowlist, task/project ownership checks, idempotency and proposal controls.
- Dispatch history is read through the admin-only Edge Function because `ai_task_dispatches` has RLS enabled and no browser-role policies; service-role access is used only server-side.
- Dispatch request IDs are unique. Replays return the existing result and do not send a second engineer request. An uncertain dispatch remains locked for manual reconciliation.
- The AI engineer creates a stored proposal. It does not change task status, apply code, merge to `main`, or deploy. Applying a proposal remains a separate administrator action.
- The new `agent-dispatch.html` page is linked from Agency HQ navigation.
- The Agent Dispatch Center dispatch-history cards now expose **Run static Quality Gate** for generated software proposals. Results include blockers/warnings, SHA-256 integrity status, and explicit limitations. This review does not generate AI code, approve, apply, merge, or deploy a proposal.
- The dispatch page calls `ai-quality-gate` directly using the proposal ID stored by the server. It does not accept proposal content from the browser.
 Dispatch requires a deliberate administrator click and confirmation because provider usage may consume credits.

### API key compatibility
- `ai-task-dispatch` and `client-project-progress` read modern `SUPABASE_SECRET_KEYS` / `SUPABASE_PUBLISHABLE_KEYS` first, with legacy environment variables as temporary fallback.
- When using a modern `sb_secret_*` key, server-side REST requests send it only in the `apikey` header; legacy JWT service-role keys continue to use the Authorization bearer header.
- Never expose secret keys in browser code or commit them to this repository.

### Client progress privacy correction
- Client project progress is now returned by the authenticated `client-project-progress` Edge Function, which validates the Supabase user session, matches the verified account email to CRM client records, and returns only allowlisted progress fields.
- The earlier public-schema client progress views were removed after the security advisor identified their default SECURITY DEFINER behavior. The client portal now calls the Edge Function instead.
- The function excludes project budgets, design preferences, internal agent identifiers, staff assignments, private completion notes and internal execution events.
- Live cross-client isolation testing still requires a real client account. No client credentials were requested or used.


### Current implementation status (2027-01-02)
- `ai-task-dispatch` Edge Function: ACTIVE, version 8. It uses modern Supabase API-key environment variables first and preserves legacy fallback.
- `ai-orchestrator` Edge Function: ACTIVE, version 12. The health-check registry includes the AI Task Dispatch Controller.
- `client-project-progress` Edge Function: ACTIVE, version 3. It matches CRM client emails case-insensitively and returns a strict field allowlist.
- `agent-dispatch.html` has been added to the Agency HQ sidebar. It displays Agency HQ plan tasks and dispatch history. A deliberate administrator confirmation is required before a proposal-generation call.
- The only dispatch-enabled task remains `30511efb-84d2-45f2-ad0a-e2ff48d63366`, mapped to `dashboard.html` on `ai-engineer-v2`. Other tasks are visible but not enabled for automated dispatch.
- No proposal-generation request was sent during this implementation. No AI provider credits were consumed, no task status changed, no repository file was applied, and no deployment was performed.
- Static/browser verification of the new page and a signed-in admin/client end-to-end test remain outstanding. Cloudflare Preview has not been confirmed for these commits.
