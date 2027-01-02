# NexBit AI Agency — Incident and Recovery Workflow

## Scope

This runbook applies only to the NexBit AI Agency internal project and the `ai-engineer-v2` development branch. It does not authorize changes to `main`, customer projects, or production. The AI Task Dispatch function only creates a proposal request for an explicitly allowlisted task in the Agency HQ project. It requires the linked plan to be `approved` or `in_progress`; draft or other plan states are rejected. It does not commit code, change an engineering task's status, merge a pull request, or deploy the dashboard.

## Before investigating

Record the UTC time, signed-in admin account, task ID, request ID, dispatch ID (if returned), proposal ID (if returned), HTTP status, and the exact non-secret error message. Never copy access tokens, service-role keys, API keys, or private credentials into an issue or chat.

Confirm the deployed function versions in Supabase before diagnosing behavior:
- `ai-orchestrator` v6
- `ai-task-dispatch` v5
- `ai-quality-gate` v3
- `ai-software-engineer` v10
- `ai-mobile-engineer` v12

## Dispatch states and recovery

| State / response | Meaning | Safe response |
|---|---|---|
| `dispatching` with HTTP 202 | A dispatch is active, or the engineer call timed out and its outcome is uncertain. | Keep the original `request_id`. Do not create a new request ID or dispatch again. Check `ai_task_dispatches`, `ai_engineer_proposals`, and Edge Function logs to reconcile the original attempt. |
| `proposal_ready` | An engineer proposal was returned and recorded. | Save the proposal ID. Run the Quality Gate, then perform human review. A proposal is not an applied code change. |
| `not_implementable` | The engineer could not produce an applicable proposal. | Read the returned explanation. Correct the task specification before another attempt; first verify that no active dispatch or pending proposal remains. |
| `pending_proposal_exists` with HTTP 409 | A non-expired pending proposal already exists for the Agency dashboard file. | Review that existing proposal. Apply or reject it through the approved review workflow before requesting another proposal. |
| `failed` | The dispatch recorded a failure. | Inspect the stored failure code and logs. Retry only after establishing that no proposal was created and the previous attempt is no longer active. |
| HTTP 401 | Missing, invalid, or expired admin session. | Sign in again through the Agency dashboard and retry only after confirming the session. |
| HTTP 403 | The account is not the configured admin, or the task/project is outside the dispatch allowlist. | Stop. Verify the signed-in admin identity and the task's project, phase, and allowlist. Do not bypass the check. |
| HTTP 409 | The request ID conflicts, the task is ineligible, or a pending proposal already exists. | Read the response and reconcile the existing record; do not blindly resubmit. |
| HTTP 5xx / network timeout | The outcome may be unknown. | Treat it as uncertain until the dispatch row, proposal table, and function logs have been checked. |

### Uncertain dispatch reconciliation

The dispatch function deliberately leaves a timed-out engineer call in `dispatching` rather than assuming it failed. This avoids duplicate proposal generation. An administrator must correlate the original request ID and dispatch row with the engineer proposal records and logs. Do not manually delete or reset a dispatch row just to unblock the button. If the evidence cannot establish whether a proposal was created, keep the task paused and escalate for manual review.

## Quality Gate outcomes

The Quality Gate v3 is a static pre-review, not a test runner or approval authority. AI Software Engineer v10 and AI Mobile Engineer v12 now invoke this gate server-side before they claim or apply a proposal. A missing, failed, mismatched, or blocked Quality Gate response stops the apply operation; the browser-only pre-review is not trusted as an enforcement boundary.

- `blocked`: at least one blocking condition was found (for example scope mismatch, expired proposal, invalid content digest, invalid base SHA, or a detected secret/risky pattern). AI Software Engineer v10 rejects the apply request server-side; do not attempt to bypass it.
- `manual_review_required`: static checks found warnings that require human assessment. Do not treat this as approval.
- `static_checks_passed_manual_review_required`: the configured static checks passed, but a human must still review the diff and test evidence.
- A successful Quality Gate response reports `writes_performed: false` and `proposal_changed: false`. It does not apply or approve the proposal.

Review the repository, branch, file path, base SHA, full diff, secrets exposure, dependency changes, and relevant test evidence. If the source file changed since proposal generation, reject or regenerate the stale proposal rather than overwriting newer work.

## Escalation and recovery sequence

1. Stop repeated submissions and preserve the original request ID.
2. Re-authenticate only if the response indicates an authentication problem.
3. Read the matching `ai_task_dispatches` record and relevant proposal row; use the function logs to resolve uncertain outcomes.
4. Run the Quality Gate against the exact proposal ID and proposal type.
5. Have a human inspect the full diff and run the required project tests.
6. Record the decision and evidence. Reject unsafe or stale proposals.
7. Keep unresolved incidents open; do not mark the engineering task complete based only on a generated proposal or a clean static pre-review.

## Release boundary

The dashboard release remains blocked until a hosting target is verified, a protected human approval gate is configured, authenticated runtime tests pass, end-to-end validation is complete, and the administrator explicitly approves release. Never merge the draft pull request, change `main`, or deploy as an incident workaround.
