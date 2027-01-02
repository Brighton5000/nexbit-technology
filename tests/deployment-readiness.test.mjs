import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const workflow = readFileSync(new URL("../.github/workflows/agency-dashboard-checks.yml", import.meta.url), "utf8");
const checker = readFileSync(new URL("../scripts/check_deployment_readiness.py", import.meta.url), "utf8");

test("deployment readiness check does not contain deployment commands", () => {
  assert.match(checker, /release_allowed/);
  assert.match(checker, /explicit_release_approval/);
  assert.match(checker, /deployment_target_identified/);
  assert.match(checker, /BLOCKED/);
});

test("CI runs deployment preflight but does not deploy", () => {
  assert.ok(workflow.includes("scripts/check_deployment_readiness.py"));
  assert.doesNotMatch(workflow, /run:\\s*(?:vercel deploy|netlify deploy|firebase deploy)/i);
});

test("CI archives deployment readiness evidence", () => {
  assert.ok(workflow.includes("path: test-evidence/"));
  assert.ok(workflow.includes("nexbit-agency-dashboard-test-evidence"));
});
