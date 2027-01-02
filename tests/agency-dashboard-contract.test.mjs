import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const html = readFileSync(new URL("../dashboard.html", import.meta.url), "utf8");

test("Agency HQ task action is scoped to the approved task ID", () => {
  assert.match(html, /task\.id===?"30511efb-84d2-45f2-ad0a-e2ff48d63366"/);
  assert.match(html, /class='dispatchAgencyTask/);
  assert.match(html, /Generate Agency Proposal/);
});

test("dispatch sends a unique idempotency request ID", () => {
  assert.match(html, /db\.functions\.invoke\("ai-task-dispatch"/);
  assert.match(html, /request_id:crypto\.randomUUID\(\)/);
});

test("Quality Gate runs only after a proposal ID is returned", () => {
  assert.match(html, /latestEngineerProposal\.proposal_id/);
  assert.match(html, /db\.functions\.invoke\("ai-quality-gate"/);
});

test("dashboard clearly distinguishes static review from test evidence", () => {
  assert.match(html, /No tests were run\./);
  assert.match(html, /This is a static pre-review, not approval or test evidence\./);
});

test("dispatch UI does not claim to commit or deploy code", () => {
  assert.match(html, /does not commit code, change task status, or deploy/);
});

test("Agency operations dashboard exposes live AI plan and task KPIs", () => {
  for (const id of ["aiPlansCount", "aiTasksCount", "aiTasksCompletedCount", "aiTasksAttentionCount"]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /db\.from\("ai_project_tasks"\)\.select\("id,plan_id,status"\)/);
  assert.match(html, /task\.status==="completed"/);
  assert.match(html, /task\.status==="blocked"\|\|task\.status==="review"/);
});

test("Project Manager generates plans for the explicitly selected project", () => {
  assert.match(html, /db\.functions\.invoke\("project-agent",\{body:\{project_id:generate\.dataset\.id\}\}\)/);
  assert.match(html, /\.eq\("project_id",view\.dataset\.id\)\.single\(\)/);
  assert.match(html, /\.eq\("plan_id",plan\.id\).*order\("sequence"/);
});

test("Project Manager approval is an explicit separate action", () => {
  assert.match(html, /plan\.status==="draft"/);
  assert.match(html, /if\(!confirm\("Approve this AI-generated project plan\?/);
  assert.match(html, /\.update\(\{status:"approved",updated_at:new Date\(\)\.toISOString\(\)\}\)/);
  assert.match(html, /Implementation has not started/);
});

test("Orchestrator routing preview is read-only and bound to the selected plan", () => {
  assert.match(html, /action:"preview_plan",plan_id:preview\.dataset\.id/);
  assert.match(html, /No tasks were dispatched or changed/);
});

test("Orchestrator health and project registry are checked independently", () => {
  assert.match(html, /action:"health_check"/);
  assert.match(html, /action:"list_projects"/);
  assert.match(html, /production deployment remains disabled/i);
});

test("Plan approval does not automatically dispatch engineering work", () => {
  const approvalSection = html.slice(html.indexOf("const approve=event.target.closest(\"#approveAiPlan\")"), html.indexOf("document.getElementById(\"checkMobileEngineer\")"));
  assert.match(approvalSection, /status:"approved"/);
  assert.doesNotMatch(approvalSection, /ai-task-dispatch|dispatch_proposal|ai-software-engineer/);
});

test("Orchestrator registry wording does not overstate live agent health", () => {
  assert.match(html, /Agent execution health is not verified by this check/i);
  assert.match(html, /agent runtime health was not tested/i);
  assert.match(html, /No agent task is run by this check/i);
});


test("CRM workspace exposes responsive section navigation and accessible status", async () => {
  const crm = readFileSync(new URL("../crm.html", import.meta.url), "utf8");
  assert.match(crm, /aria-label="CRM workspace sections"/);
  for (const id of ["pipeline", "organizations", "contacts", "leads", "opportunities", "followups", "activities"]) {
    assert.match(crm, new RegExp('id="' + id + '"'));
    assert.match(crm, new RegExp('href="#' + id + '"'));
  }
  assert.match(crm, /role="status" aria-live="polite"/);
  assert.match(crm, /\.crm-nav/);
  assert.match(crm, /@media\(max-width:650px\)/);
});


test("Project Manager workspace exposes live planning metrics and approval states", () => {
  assert.match(html, /pm-workspace/);
  assert.match(html, /class="pm-metrics"/);
  for (const id of ["pmProjectsCount", "pmDraftsCount", "pmApprovedCount", "pmTasksCount"]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /function renderAiProjectManager\(projects,plans,tasks\)/);
  assert.match(html, /plans\.filter\(plan=>plan\.status==="draft"\)/);
  assert.match(html, /plans\.filter\(plan=>plan\.status==="approved"\)/);
  assert.match(html, /pm-status-approved/);
  assert.match(html, /pm-status-draft/);
  assert.match(html, /Founder approval required/);
  assert.match(html, /@media\(max-width:760px\)/);
});


test("Orchestrator control plane exposes responsive registry summaries without implying runtime health", () => {
  for (const id of ["orchestratorVersion", "orchestratorAgentCount", "orchestratorProjectCount", "orchestratorAgents", "orchestratorProjects"]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /class="orchestrator-metrics"/);
  assert.match(html, /class="orchestrator-columns"/);
  assert.match(html, /agent runtime health was not tested/i);
  assert.match(html, /does not dispatch tasks, generate code, modify projects, commit files, or deploy software/i);
  assert.match(html, /@media\(max-width:760px\)/);
});


test("Agency HQ dashboard renders the deployed server-side summary", () => {
  for (const id of ["agency-operations", "agencyPlansTotal", "agencyTasksTotal", "agencyProposalsTotal", "agencyDispatchesTotal", "agencySummaryBreakdown", "agencyRecentAudit", "agencySummaryStatus", "refreshAgencySummary"]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /action:"dashboard_summary"/);
  assert.match(html, /function loadAgencyHqSummary\(\)/);
  assert.match(html, /customer projects, including Retail POS, are excluded/i);
  assert.match(html, /Agent runtime health is not verified/i);
  assert.match(html, /safe\(item\.action\)/);
});

test("Agency HQ dashboard summary is admin-authenticated, fixed-scope and read-only", async () => {
  const source = readFileSync(new URL("../supabase/drafts/agency-dashboard-summary.ts", import.meta.url), "utf8");
  const summary = readFileSync(new URL("../supabase/functions/ai-orchestrator/agency-dashboard-summary.ts", import.meta.url), "utf8");
  assert.match(source, /auth\/v1\/user/);
  assert.match(source, /user\.email/);
  assert.match(source, /ADMIN_EMAIL = "shamteally03@gmail\.com"/);
  assert.match(summary, /AGENCY_HQ_PROJECT_ID = "df4a43d0-4987-45d3-9eca-08d428a86b82"/);
  assert.match(summary, /ai_task_dispatches\?project_id=eq\./);
  assert.match(summary, /ai_engineer_proposals\?id=in\.\(/);
  assert.match(summary, /ai_engineer_audit\?proposal_id=in\.\(/);
  assert.match(summary, /Range-Unit/);
  assert.match(summary, /page\.length < pageSize/);
  assert.match(summary, /\.sort\(\(a, b\) => b\.created_at\.localeCompare\(a\.created_at\)\)/);
  assert.match(summary, /\.slice\(0, 10\)/);
  assert.match(summary, /customer_projects_included: false/);
  assert.match(summary, /read_only: true/);
  assert.doesNotMatch(summary, /\.insert\(|\.update\(|\.upsert\(|\.delete\(/);
  assert.doesNotMatch(summary, /proposed_file_content|actor_email|details|select=\*/);
  assert.match(summary, /agent_runtime_health: "not_verified"/);
  assert.match(source, /Cache-Control": "no-store"/);
});
