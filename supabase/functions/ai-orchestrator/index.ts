import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { getAgencyDashboardSummary } from "./agency-dashboard-summary.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const ADMIN = "shamteally03@gmail.com";

function out(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
function safeText(value: unknown, max = 200) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function readConfiguredKey(modernEnv: string, legacyEnv: string): string | undefined {
  const modern = Deno.env.get(modernEnv);
  if (modern) {
    try {
      const parsed = JSON.parse(modern);
      if (typeof parsed?.default === "string" && parsed.default.length > 0) return parsed.default;
    } catch {
      // Fall back to the legacy environment variable when modern config is malformed.
    }
  }
  return Deno.env.get(legacyEnv) || undefined;
}
async function dbGet(path: string, service: string) {
  const url = Deno.env.get("SUPABASE_URL");
  const response = await fetch(url + "/rest/v1/" + path, {
    headers: { apikey: service, Authorization: "Bearer " + service },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("Database read failed: " + response.status);
  return await response.json();
}
async function dbRpc(name: string, payload: Record<string, unknown>, service: string) {
  const url = Deno.env.get("SUPABASE_URL");
  const response = await fetch(url + "/rest/v1/rpc/" + name, {
    method: "POST",
    headers: { apikey: service, Authorization: "Bearer " + service, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("Database operation failed: " + response.status);
  return await response.json();
}
const AGENTS = [
  { name: "NexBit AI Customer Agent", function_slug: "clever-function", status: "active", role: "Customer support and project intake", verified: true },
  { name: "AI Project Manager", function_slug: "project-agent", status: "active", role: "Project planning and task management", verified: true },
  { name: "AI Task Dispatch Controller", function_slug: "ai-task-dispatch", status: "active", role: "Admin-authenticated, idempotent proposal-only dispatch for explicitly allowlisted Agency HQ tasks", verified: true },
  { name: "AI Software Engineer", function_slug: "ai-software-engineer", status: "active", role: "Restricted software proposals and approved development-branch changes", verified: true },
  { name: "AI Mobile Engineer", function_slug: "ai-mobile-engineer", status: "active", role: "Restricted mobile code proposals and approved development-branch changes", verified: true },
  { name: "NexBit AI Quality Gate", function_slug: "ai-quality-gate", status: "limited", role: "Admin-only static pre-review of engineering proposals; not a replacement for tests or human security review", verified: true },
  { name: "DevOps and Deployment Agent", function_slug: null, status: "not_configured", role: "Release automation is not yet deployed", verified: false },
];

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return out({ success: false, error: "Method not allowed" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const anon = readConfiguredKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
    const service = readConfiguredKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!url || !anon || !service) return out({ success: false, error: "Server configuration missing." }, 503);
    if (!jwt) return out({ success: false, error: "Authentication required." }, 401);

    const auth = await fetch(url + "/auth/v1/user", {
      headers: { apikey: anon, Authorization: "Bearer " + jwt },
      signal: AbortSignal.timeout(10000),
    });
    if (!auth.ok) return out({ success: false, error: "Invalid session." }, 401);
    const user = await auth.json();
    if (String(user.email || "").toLowerCase() !== ADMIN) return out({ success: false, error: "Not authorized." }, 403);

    const body = await req.json().catch(() => ({}));
    const action = safeText(body.action || "health_check", 40);

    if (action === "list_client_requests") {
      const requests = await dbGet("client_requests?select=id,client_name,client_email,client_phone,country_code,currency_code,preferred_language,timezone,service_type,project_details,estimated_budget,status,created_at&order=created_at.desc&limit=100", service);
      return out({ success: true, action, requests, count: requests.length });
    }

    if (action === "convert_client_request") {
      const requestId = safeText(body.request_id, 36);
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) return out({ success: false, error: "A valid request_id is required." }, 400);
      const converted = await dbRpc("admin_convert_client_request_to_lead", { p_request_id: requestId }, service);
      if (!Array.isArray(converted) || converted.length !== 1 || typeof converted[0].lead_id !== "string") return out({ success: false, error: "Request conversion returned an unexpected result." }, 500);
      return out({ success: true, action, lead_id: converted[0].lead_id, created: converted[0].created === true });
    }

    if (action === "dashboard_summary") {
      const summary = await getAgencyDashboardSummary(url, service);
      const status = typeof summary.status === "number" ? summary.status : 200;
      if (summary.success !== true) {
        return out({ success: false, error: safeText(summary.error, 160) || "Dashboard summary unavailable." }, status);
      }
      return out(summary);
    }

    if (action === "health_check") {
      return out({ success: true, service: "NexBit AI Agency Orchestrator", version: 10,
        authenticated_admin: true, project_scope: "multi_project",
        agents: AGENTS, production_deployment_enabled: false,
        message: "Agency orchestration service is available. Agent readiness reflects deployed capabilities only." });
    }

    if (action === "list_projects") {
      const projects = await dbGet("projects?select=id,project_name,service_type,status,created_at&order=created_at.desc&limit=100", service);
      return out({ success: true, action, projects, count: projects.length });
    }

    if (action === "preview_plan") {
      const planId = safeText(body.plan_id, 64);
      const projectId = safeText(body.project_id, 64);
      if (!planId && !projectId) return out({ success: false, error: "Provide plan_id or project_id." }, 400);

      const filter = planId ? "id=eq." + encodeURIComponent(planId) : "project_id=eq." + encodeURIComponent(projectId);
      const plans = await dbGet("ai_project_plans?" + filter + "&select=id,project_id,status,project_summary&order=created_at.desc&limit=10", service);
      if (!Array.isArray(plans) || plans.length === 0) return out({ success: false, error: "No project plan found." }, 404);
      if (planId && plans.length !== 1) return out({ success: false, error: "Plan selection is ambiguous." }, 409);

      const results = [];
      for (const plan of plans) {
        const projects = await dbGet("projects?id=eq." + encodeURIComponent(plan.project_id) + "&select=id,project_name,service_type,status&limit=1", service);
        if (!Array.isArray(projects) || projects.length !== 1) continue;
        const tasks = await dbGet("ai_project_tasks?plan_id=eq." + encodeURIComponent(plan.id) + "&select=id,title,phase,priority,status,sequence,assigned_to&order=sequence.asc", service);
        const route = (phase: string, projectId: string, serviceType: string) => {
          if (phase === "Frontend" || phase === "Initialization") {
            if (projectId === "df4a43d0-4987-45d3-9eca-08d428a86b82" && serviceType === "Internal Product Development") {
              return { agent: "AI Software Engineer", availability: "limited", execution: "proposal_only", repository_scope: "Brighton5000/nexbit-technology", branch_scope: "ai-engineer-v2" };
            }
            if (projectId === "fc914133-0d91-4c15-9727-9225377945f1" && serviceType === "Mobile App Development") {
              return { agent: "AI Mobile Engineer", availability: "limited", execution: "proposal_only", repository_scope: "Brighton5000/nexbit-retail-management", branch_scope: "ai-mobile-engineer-v1" };
            }
            return { agent: "Relevant Software or Mobile Engineer", availability: "not_configured_for_this_project", execution: "not_available", reason: "No repository and branch scope has been approved for this project." };
          }
          if (phase === "Backend") return { agent: "AI Backend Engineer", availability: "not_configured", execution: "not_available" };
          if (phase === "Security") return { agent: "NexBit AI Quality Gate", availability: "limited", execution: "static_pre_review_only" };
          if (phase === "Testing") return { agent: "QA Agent", availability: "not_configured", execution: "not_available" };
          if (phase === "Deployment") return { agent: "DevOps and Deployment Agent", availability: "not_configured", execution: "not_available" };
          if (phase === "Integration" || phase === "Architecture") return { agent: "AI Technical Lead + relevant engineer", availability: "partial", execution: "manual_coordination" };
          return { agent: "AI Project Manager", availability: "planning_only", execution: "planning_only" };
        };
        const routed = tasks.map((task: Record<string, unknown>) => ({
          task_id: task.id, sequence: task.sequence, title: task.title, phase: task.phase,
          priority: task.priority, current_status: task.status, ...route(String(task.phase), String(projects[0].id), String(projects[0].service_type)),
        }));
        results.push({
          project: projects[0], plan_id: plan.id, plan_status: plan.status,
          project_summary: plan.project_summary, tasks: routed,
          counts: {
            total: routed.length,
            proposal_only: routed.filter((x: any) => x.execution === "proposal_only").length,
            manual_coordination: routed.filter((x: any) => x.execution === "manual_coordination").length,
            unavailable: routed.filter((x: any) => x.execution === "not_available").length,
            planning_only: routed.filter((x: any) => x.execution === "planning_only").length,
          },
        });
      }
      return out({ success: true, action, projects: results, writes_performed: false,
        tasks_dispatched: false, tasks_changed: false,
        message: "Read-only multi-project plan preview. This endpoint does not claim task execution or change task status." });
    }

    return out({ success: false, error: "Unsupported action. Use health_check, list_projects, preview_plan, dashboard_summary, list_client_requests, or convert_client_request." }, 400);
  } catch (error) {
    console.error("NexBit Orchestrator error", error instanceof Error ? error.message : "unknown");
    return out({ success: false, error: "Orchestrator request failed." }, 500);
  }
});