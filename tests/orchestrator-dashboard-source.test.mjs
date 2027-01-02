import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const orchestrator = readFileSync("supabase/functions/ai-orchestrator/index.ts", "utf8");
const summary = readFileSync("supabase/functions/ai-orchestrator/agency-dashboard-summary.ts", "utf8");

test("Orchestrator v6 exposes the read-only Agency HQ summary action", () => {
  assert.match(orchestrator, /action === "dashboard_summary"/);
  assert.match(orchestrator, /getAgencyDashboardSummary\\(url, service\\)/);
  assert.match(orchestrator, /SUPABASE_PUBLISHABLE_KEYS/);
  assert.match(orchestrator, /SUPABASE_SECRET_KEYS/);
});

test("summary queries are read-only and pinned to the Agency HQ project", () => {
  assert.match(summary, /const AGENCY_HQ_PROJECT_ID = "df4a43d0-4987-45d3-9eca-08d428a86b82"/);
  assert.match(summary, /method: "GET"/);
  assert.match(summary, /customer_projects_included: false/);
  assert.match(summary, /agent_runtime_health: "not_verified"/);
  assert.doesNotMatch(summary, /\\.insert\\(|\\.update\\(|\\.delete\\(|\\.upsert\\(/);
});

test("dashboard proposal and audit queries select only allowlisted fields", () => {
  assert.match(summary, /ai_engineer_proposals\\?id=in\\."\\s*\\+\\s*ids\\s*\\+\\s*"\\)&select=id,status,created_at,expires_at,applied_at,commit_sha/);
  assert.match(summary, /ai_engineer_audit\\?proposal_id=in\\."\\s*\\+\\s*ids\\s*\\+\\s*"\\)&select=created_at,action,repository,target_branch,file_path/);
  assert.doesNotMatch(summary, /proposed_file_content|actor_email|details/);
});
