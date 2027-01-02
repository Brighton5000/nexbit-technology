// DEVELOPMENT DRAFT — not deployed.
// Merge into ai-orchestrator only after review, runtime tests, and separate deployment approval.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const AGENCY_HQ_PROJECT_ID = "df4a43d0-4987-45d3-9eca-08d428a86b82";
const ADMIN_EMAIL = "shamteally03@gmail.com";
const TASK_STATES = ["pending", "in_progress", "blocked", "review", "completed"];

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
function groupCounts(rows: Array<{ status?: string | null }>, allowed?: string[]) {
  const counts: Record<string, number> = {};
  for (const row of rows) {
    const status = typeof row.status === "string" ? row.status : "unknown";
    if (!allowed || allowed.includes(status)) counts[status] = (counts[status] || 0) + 1;
  }
  return counts;
}

function readConfiguredKey(modernEnv: string, legacyEnv: string): string | undefined {
  const modern = Deno.env.get(modernEnv);
  if (modern) {
    try {
      const parsed = JSON.parse(modern);
      if (typeof parsed?.default === "string" && parsed.default.length > 0) return parsed.default;
    } catch {
      // Ignore malformed modern key configuration and fall back to legacy env.
    }
  }
  return Deno.env.get(legacyEnv) || undefined;
}

export async function handleAgencyDashboardSummary(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = readConfiguredKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
  const serviceRoleKey = readConfiguredKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
  const authorization = req.headers.get("Authorization") || "";
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json({ success: false, error: "Server configuration unavailable." }, 503);
  }
  if (!token) return json({ success: false, error: "Authentication required." }, 401);

  try {
    // Verify the bearer token against Supabase Auth; do not trust client metadata.
    const authClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !authData.user) return json({ success: false, error: "Invalid session." }, 401);
    if ((authData.user.email || "").toLowerCase() !== ADMIN_EMAIL) {
      return json({ success: false, error: "Not authorized." }, 403);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Fixed project scope: caller cannot supply a different project ID.
    const { data: projects, error: projectError } = await admin
      .from("projects")
      .select("id,project_name,service_type,status")
      .eq("id", AGENCY_HQ_PROJECT_ID)
      .limit(1);
    if (projectError) throw projectError;
    if (!projects?.length) return json({ success: false, error: "Agency HQ project was not found." }, 404);

    const { data: plans, error: plansError } = await admin
      .from("ai_project_plans")
      .select("id,status")
      .eq("project_id", AGENCY_HQ_PROJECT_ID);
    if (plansError) throw plansError;
    const planIds = (plans || []).map((plan) => plan.id);

    let tasks: Array<{ id: string; status: string }> = [];
    if (planIds.length) {
      const { data, error } = await admin.from("ai_project_tasks").select("id,status").in("plan_id", planIds);
      if (error) throw error;
      tasks = data || [];
    }

    // Page through the complete Agency HQ dispatch set. A fixed limit would
    // silently undercount once the project grows beyond that limit.
    type DispatchRow = { id: string; status: string; proposal_id: string | null; repository: string | null; target_branch: string | null; file_path: string | null; created_at: string };
    const scopedDispatches: DispatchRow[] = [];
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await admin
        .from("ai_task_dispatches")
        .select("id,status,proposal_id,repository,target_branch,file_path,created_at")
        .eq("project_id", AGENCY_HQ_PROJECT_ID)
        .order("created_at", { ascending: false })
        .range(offset, offset + pageSize - 1);
      if (error) throw error;
      const page = data || [];
      scopedDispatches.push(...page);
      if (page.length < pageSize) break;
    }
    const proposalIds = [...new Set(scopedDispatches.map((row) => row.proposal_id).filter((id): id is string => Boolean(id)))];

    // Proposal and audit tables have no project_id. Query in bounded ID chunks
    // derived only from the fixed Agency HQ dispatch set.
    type ProposalRow = { id: string; status: string; created_at: string; expires_at: string | null; applied_at: string | null; commit_sha: string | null };
    const proposals: ProposalRow[] = [];
    for (let index = 0; index < proposalIds.length; index += 100) {
      const idChunk = proposalIds.slice(index, index + 100);
      const { data, error } = await admin
        .from("ai_engineer_proposals")
        .select("id,status,created_at,expires_at,applied_at,commit_sha")
        .in("id", idChunk);
      if (error) throw error;
      proposals.push(...(data || []));
    }

    // Fetch the newest audit rows per bounded chunk, then return the global
    // newest ten. Raw audit details and proposal content are never selected.
    type AuditRow = { created_at: string; action: string; repository: string | null; target_branch: string | null; file_path: string | null };
    const auditCandidates: AuditRow[] = [];
    for (let index = 0; index < proposalIds.length; index += 100) {
      const idChunk = proposalIds.slice(index, index + 100);
      const { data, error } = await admin
        .from("ai_engineer_audit")
        .select("created_at,action,repository,target_branch,file_path")
        .in("proposal_id", idChunk)
        .order("created_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      auditCandidates.push(...(data || []));
    }
    const audit = auditCandidates
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 10);

    const taskCounts: Record<string, number> = Object.fromEntries(TASK_STATES.map((state) => [state, 0]));
    for (const task of tasks) taskCounts[task.status] = (taskCounts[task.status] || 0) + 1;

    return json({
      success: true,
      scope: "agency_hq",
      project: projects[0],
      plan: { total: (plans || []).length, statuses: groupCounts(plans || []) },
      tasks: { total: tasks.length, statuses: taskCounts },
      proposals: { total: proposals.length, statuses: groupCounts(proposals) },
      dispatches: { total: scopedDispatches.length, statuses: groupCounts(scopedDispatches) },
      recent_audit: audit,
      agent_runtime_health: "not_verified",
      read_only: true,
      customer_projects_included: false,
    });
  } catch (error) {
    console.error("Agency dashboard summary failed:", error instanceof Error ? error.message : "unknown");
    return json({ success: false, error: "Unable to load Agency HQ summary." }, 500);
  }
}
