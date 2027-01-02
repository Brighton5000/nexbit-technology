import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const orchestrator = readFileSync("supabase/functions/ai-orchestrator/index.ts", "utf8");
const summary = readFileSync("supabase/functions/ai-orchestrator/agency-dashboard-summary.ts", "utf8");

test("Orchestrator v6 exposes the read-only Agency HQ summary action", () => {
  assert.ok(orchestrator.includes('action === "dashboard_summary"'));
  assert.ok(orchestrator.includes("getAgencyDashboardSummary(url, service)"));
  assert.ok(orchestrator.includes("SUPABASE_PUBLISHABLE_KEYS"));
  assert.ok(orchestrator.includes("SUPABASE_SECRET_KEYS"));
});

test("summary queries are read-only and pinned to the Agency HQ project", () => {
  assert.ok(summary.includes('const AGENCY_HQ_PROJECT_ID = "df4a43d0-4987-45d3-9eca-08d428a86b82"'));
  assert.ok(summary.includes('method: "GET"'));
  assert.ok(summary.includes("customer_projects_included: false"));
  assert.ok(summary.includes('agent_runtime_health: "not_verified"'));
  assert.ok(!summary.includes(".insert("));
  assert.ok(!summary.includes(".update("));
  assert.ok(!summary.includes(".delete("));
  assert.ok(!summary.includes(".upsert("));
});

test("dashboard proposal and audit queries select only allowlisted fields", () => {
  assert.ok(summary.includes('ai_engineer_proposals?id=in.(" + ids + ")&select=id,status,created_at,expires_at,applied_at,commit_sha'));
  assert.ok(summary.includes('ai_engineer_audit?proposal_id=in.(" + ids + ")&select=created_at,action,repository,target_branch,file_path'));
  assert.ok(!summary.includes("proposed_file_content"));
  assert.ok(!summary.includes("actor_email"));
  assert.ok(!summary.includes("details"));
});
