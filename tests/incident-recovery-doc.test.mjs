import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const runbook = readFileSync(new URL("../docs/incident-recovery.md", import.meta.url), "utf8");

test("runbook prevents duplicate retries for uncertain dispatches", () => {
  assert.match(runbook, /dispatching.*HTTP 202/s);
  assert.match(runbook, /Keep the original `request_id`/);
  assert.match(runbook, /Do not create a new request ID/);
});

test("runbook documents all dispatch outcomes and conflict handling", () => {
  for (const state of ["proposal_ready", "not_implementable", "pending_proposal_exists", "failed"]) {
    assert.ok(runbook.includes(state), "missing dispatch state: " + state);
  }
  assert.match(runbook, /HTTP 401/);
  assert.match(runbook, /HTTP 403/);
  assert.match(runbook, /HTTP 409/);
  assert.match(runbook, /HTTP 5xx/);
});

test("runbook records the verified active Edge Function versions", () => {
  assert.match(runbook, /ai-orchestrator` v6/);
  assert.match(runbook, /ai-task-dispatch` v3/);
  assert.match(runbook, /ai-quality-gate` v3/);
  assert.match(runbook, /ai-software-engineer` v10/);
  assert.match(runbook, /ai-mobile-engineer` v12/);
});

test("runbook distinguishes static Quality Gate results from human approval", () => {
  assert.match(runbook, /Quality Gate v3/);
  assert.match(runbook, /static_checks_passed_manual_review_required/);
  assert.match(runbook, /manual_review_required/);
  assert.match(runbook, /does not apply or approve the proposal/);
});

test("runbook preserves the development-only and release approval boundaries", () => {
  assert.match(runbook, /ai-engineer-v2/);
  assert.match(runbook, /Never merge the draft pull request, change `main`, or deploy/);
  assert.match(runbook, /do not mark the engineering task complete/);
});

test("runbook documents server-side Quality Gate enforcement in AI Software Engineer v10", () => {
  assert.match(runbook, /invoke this gate server-side before they claim or apply/);
  assert.match(runbook, /missing, failed, mismatched, or blocked Quality Gate response stops the apply operation/);
});
