const AGENCY_HQ_PROJECT_ID = "df4a43d0-4987-45d3-9eca-08d428a86b82";
const TASK_STATES = ["pending", "in_progress", "blocked", "review", "completed"];

type Row = Record<string, unknown>;

async function readRows(
  supabaseUrl: string,
  serviceKey: string,
  resource: string,
  range?: { from: number; to: number },
): Promise<Row[]> {
  const headers = new Headers({
    apikey: serviceKey,
    Authorization: "Bearer " + serviceKey,
  });
  if (range) {
    headers.set("Range-Unit", "items");
    headers.set("Range", String(range.from) + "-" + String(range.to));
  }
  const response = await fetch(supabaseUrl + "/rest/v1/" + resource, {
    method: "GET",
    headers,
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("Agency dashboard read failed: " + response.status);
  const data = await response.json();
  if (!Array.isArray(data)) throw new Error("Unexpected Agency dashboard data shape.");
  return data as Row[];
}

function counts(rows: Row[]) {
  const result: Record<string, number> = {};
  for (const row of rows) {
    const status = typeof row.status === "string" ? row.status : "unknown";
    result[status] = (result[status] || 0) + 1;
  }
  return result;
}

export async function getAgencyDashboardSummary(
  supabaseUrl: string,
  serviceKey: string,
): Promise<Record<string, unknown>> {
  const projects = await readRows(
    supabaseUrl,
    serviceKey,
    "projects?id=eq." + AGENCY_HQ_PROJECT_ID + "&select=id,project_name,service_type,status&limit=1",
  );
  if (projects.length === 0) {
    return { success: false, error: "Agency HQ project was not found.", status: 404 };
  }

  const plans = await readRows(
    supabaseUrl,
    serviceKey,
    "ai_project_plans?project_id=eq." + AGENCY_HQ_PROJECT_ID + "&select=id,status",
  );
  const planIds = plans.map((plan) => String(plan.id)).filter(Boolean);

  let tasks: Row[] = [];
  for (let index = 0; index < planIds.length; index += 100) {
    const ids = planIds.slice(index, index + 100).join(",");
    if (!ids) continue;
    tasks.push(...await readRows(
      supabaseUrl,
      serviceKey,
      "ai_project_tasks?plan_id=in.(" + ids + ")&select=id,status",
    ));
  }

  type Dispatch = Row & {
    id: string;
    status: string;
    proposal_id: string | null;
    created_at: string;
  };
  const dispatches: Dispatch[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const page = await readRows(
      supabaseUrl,
      serviceKey,
      "ai_task_dispatches?project_id=eq." + AGENCY_HQ_PROJECT_ID + "&select=id,status,proposal_id,repository,target_branch,file_path,created_at&order=created_at.desc",
      { from: offset, to: offset + pageSize - 1 },
    );
    dispatches.push(...page as Dispatch[]);
    if (page.length < pageSize) break;
  }

  const proposalIds = [...new Set(
    dispatches.map((row) => row.proposal_id).filter((id): id is string => typeof id === "string" && id.length > 0),
  )];
  type Proposal = Row & { id: string; status: string };
  const proposals: Proposal[] = [];
  type Audit = {
    created_at: string;
    action: string;
    repository: string | null;
    target_branch: string | null;
    file_path: string | null;
  };
  const auditCandidates: Audit[] = [];

  for (let index = 0; index < proposalIds.length; index += 100) {
    const ids = proposalIds.slice(index, index + 100).join(",");
    if (!ids) continue;
    proposals.push(...await readRows(
      supabaseUrl,
      serviceKey,
      "ai_engineer_proposals?id=in.(" + ids + ")&select=id,status,created_at,expires_at,applied_at,commit_sha",
    ) as Proposal[]);
    auditCandidates.push(...await readRows(
      supabaseUrl,
      serviceKey,
      "ai_engineer_audit?proposal_id=in.(" + ids + ")&select=created_at,action,repository,target_branch,file_path&order=created_at.desc&limit=10",
    ) as Audit[]);
  }

  const taskCounts: Record<string, number> = Object.fromEntries(TASK_STATES.map((state) => [state, 0]));
  for (const task of tasks) {
    const status = typeof task.status === "string" ? task.status : "unknown";
    taskCounts[status] = (taskCounts[status] || 0) + 1;
  }
  const recentAudit = auditCandidates
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 10);

  return {
    success: true,
    scope: "agency_hq",
    project: projects[0],
    plan: { total: plans.length, statuses: counts(plans) },
    tasks: { total: tasks.length, statuses: taskCounts },
    proposals: { total: proposals.length, statuses: counts(proposals) },
    dispatches: { total: dispatches.length, statuses: counts(dispatches) },
    recent_audit: recentAudit,
    agent_runtime_health: "not_verified",
    read_only: true,
    customer_projects_included: false,
  };
}