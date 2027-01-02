import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const ADMIN = "shamteally03@gmail.com";
const AGENCY_PROJECT_ID = "df4a43d0-4987-45d3-9eca-08d428a86b82";
const ALLOWED_TASKS: Record<string, { phase: string; file_path: string }> = {
  "30511efb-84d2-45f2-ad0a-e2ff48d63366": { phase: "Frontend", file_path: "dashboard.html" },
};
const REPOSITORY = "Brighton5000/nexbit-technology";
const BRANCH = "ai-engineer-v2";

function out(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...cors, "Content-Type": "application/json" },
  });
}
function uuid(value: unknown): string {
  const v = typeof value === "string" ? value.trim() : "";
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v) ? v : "";
}
function dbHeaders(service: string) {
  const headers: Record<string, string> = { apikey: service, "Content-Type": "application/json" };
  if (!service.startsWith("sb_secret_")) headers.Authorization = "Bearer " + service;
  return headers;
}
async function dbGet(path: string, service: string) {
  const response = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/" + path, {
    headers: dbHeaders(service), signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("Database read failed: " + response.status);
  return await response.json();
}
async function dbPost(path: string, service: string, body: unknown) {
  return await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/" + path, {
    method: "POST",
    headers: { ...dbHeaders(service), Prefer: "return=representation" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(12000),
  });
}
async function dbPatch(id: string, service: string, patch: Record<string, unknown>) {
  const response = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/ai_task_dispatches?id=eq." + encodeURIComponent(id), {
    method: "PATCH",
    headers: { ...dbHeaders(service), Prefer: "return=minimal" },
    body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("Dispatch state update failed: " + response.status);
}
async function getDispatch(requestId: string, actor: string, service: string) {
  const rows = await dbGet("ai_task_dispatches?request_id=eq." + encodeURIComponent(requestId) +
    "&actor_email=eq." + encodeURIComponent(actor) + "&select=*&limit=1", service);
  return Array.isArray(rows) && rows.length === 1 ? rows[0] : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return out({ success: false, error: "Method not allowed." }, 405);

  let dispatchRowId = "";
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const readConfiguredKey = (modernEnv: string, legacyEnv: string): string | undefined => {
      const raw = Deno.env.get(modernEnv);
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (typeof parsed?.default === "string" && parsed.default.length > 0) return parsed.default;
        } catch { /* legacy fallback during key migration */ }
      }
      return Deno.env.get(legacyEnv) || undefined;
    };
    const service = readConfiguredKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
    const anon = readConfiguredKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
    const jwtHeader = req.headers.get("Authorization") || "";
    const jwt = jwtHeader.replace(/^Bearer\s+/i, "");
    if (!url || !service || !anon) return out({ success: false, error: "Server configuration missing." }, 503);
    if (!jwt || jwt === jwtHeader) return out({ success: false, error: "Authentication required." }, 401);

    const auth = await fetch(url + "/auth/v1/user", {
      headers: { apikey: anon, Authorization: "Bearer " + jwt },
      signal: AbortSignal.timeout(10000),
    });
    if (!auth.ok) return out({ success: false, error: "Invalid session." }, 401);
    const user = await auth.json();
    const actor = String(user.email || "").toLowerCase();
    if (actor !== ADMIN) return out({ success: false, error: "Not authorized." }, 403);

    const body = await req.json().catch(() => ({}));
    const action = typeof body.action === "string" ? body.action : "";
    if (action === "list_agency_dispatch_data") {
      const plans = await dbGet("ai_project_plans?project_id=eq." + encodeURIComponent(AGENCY_PROJECT_ID) +
        "&select=id,status,project_summary,created_at&order=created_at.desc&limit=1", service);
      if (!Array.isArray(plans) || plans.length !== 1) return out({ success: false, error: "Agency HQ plan not found." }, 404);
      const plan = plans[0];
      const [tasks, dispatches] = await Promise.all([
        dbGet("ai_project_tasks?plan_id=eq." + encodeURIComponent(plan.id) +
          "&select=id,title,description,phase,priority,status,sequence,assigned_to&order=sequence.asc", service),
        dbGet("ai_task_dispatches?project_id=eq." + encodeURIComponent(AGENCY_PROJECT_ID) +
          "&select=id,request_id,task_id,agent_slug,repository,target_branch,file_path,status,proposal_id,failure_code,response,created_at,updated_at&order=created_at.desc&limit=100", service),
      ]);
      const safeDispatches = Array.isArray(dispatches) ? dispatches.map((row: Record<string, unknown>) => {
        const response = row.response && typeof row.response === "object" ? row.response as Record<string, unknown> : {};
        return {
          id: row.id, request_id: row.request_id, task_id: row.task_id, agent_slug: row.agent_slug,
          repository: row.repository, target_branch: row.target_branch, file_path: row.file_path,
          status: row.status, proposal_id: row.proposal_id, failure_code: row.failure_code,
          summary: typeof response.summary === "string" ? response.summary.slice(0, 1200) : "",
          message: typeof response.message === "string" ? response.message.slice(0, 600) : "",
          created_at: row.created_at, updated_at: row.updated_at,
        };
      }) : [];
      return out({
        success: true, action, project_id: AGENCY_PROJECT_ID,
        plan: { id: plan.id, status: plan.status, project_summary: plan.project_summary },
        tasks: Array.isArray(tasks) ? tasks : [], dispatches: safeDispatches,
        automated_allowlist: [{ task_id: "30511efb-84d2-45f2-ad0a-e2ff48d63366", agent_slug: "ai-software-engineer", repository: REPOSITORY, branch: BRANCH, file_path: "dashboard.html" }],
        execution_boundary: "Only the explicitly allowlisted Agency HQ task can request a code proposal. No task status change, merge, or deployment is performed.",
      });
    }
    if (action !== "dispatch_proposal") return out({ success: false, error: "Unsupported action." }, 400);
    const taskId = uuid(body.task_id);
    const requestId = uuid(body.request_id);
    if (!taskId || !requestId) return out({ success: false, error: "Valid task_id and request_id UUIDs are required." }, 400);

    const allowed = ALLOWED_TASKS[taskId];
    if (!allowed) return out({ success: false, error: "This task is not enabled for automated dispatch." }, 403);

    const existing = await getDispatch(requestId, actor, service);
    if (existing) {
      if (existing.task_id !== taskId) return out({ success: false, error: "This request_id is already bound to another task." }, 409);
      if (existing.status === "dispatching") return out({
        success: false, status: "dispatching", idempotent_replay: true,
        error: "The original dispatch is still in progress or its outcome is uncertain. Do not submit a new request ID.",
        dispatch_id: existing.id,
      }, 202);
      return out({
        success: existing.status === "proposal_ready" || existing.status === "not_implementable",
        status: existing.status, idempotent_replay: true, dispatch_id: existing.id,
        proposal_id: existing.proposal_id, response: existing.response,
        message: "Existing dispatch result returned; no second engineer request was sent.",
      }, existing.status === "failed" ? 409 : 200);
    }

    const tasks = await dbGet("ai_project_tasks?id=eq." + encodeURIComponent(taskId) +
      "&select=id,plan_id,title,description,phase,priority,status&limit=1", service);
    if (!Array.isArray(tasks) || tasks.length !== 1) return out({ success: false, error: "Task not found." }, 404);
    const task = tasks[0];
    if (task.phase !== allowed.phase || !["pending", "in_progress"].includes(task.status)) {
      return out({ success: false, error: "Task phase or status is not eligible for dispatch." }, 409);
    }
    const plans = await dbGet("ai_project_plans?id=eq." + encodeURIComponent(task.plan_id) +
      "&select=id,project_id,status&limit=1", service);
    if (!Array.isArray(plans) || plans.length !== 1 || plans[0].project_id !== AGENCY_PROJECT_ID || !["approved", "in_progress"].includes(String(plans[0].status))) {
      return out({ success: false, error: "Task does not belong to the NexBit Agency HQ project." }, 403);
    }
    const project = await dbGet("projects?id=eq." + encodeURIComponent(AGENCY_PROJECT_ID) +
      "&select=id,service_type&limit=1", service);
    if (!Array.isArray(project) || project.length !== 1 || project[0].service_type !== "Internal Product Development") {
      return out({ success: false, error: "Agency project identity check failed." }, 403);
    }

    const activeDispatches = await dbGet("ai_task_dispatches?task_id=eq." + encodeURIComponent(taskId) +
      "&actor_email=eq." + encodeURIComponent(actor) + "&status=eq.dispatching&select=id,request_id,created_at&order=created_at.desc&limit=1", service);
    if (Array.isArray(activeDispatches) && activeDispatches.length) {
      return out({
        success: false, status: "dispatching", dispatch_id: activeDispatches[0].id,
        error: "This task already has an active or uncertain dispatch. Wait for reconciliation; do not start another proposal request.",
      }, 202);
    }

    const pendingProposals = await dbGet("ai_engineer_proposals?actor_email=eq." + encodeURIComponent(actor) +
      "&repository=eq." + encodeURIComponent(REPOSITORY) + "&target_branch=eq." + encodeURIComponent(BRANCH) +
      "&file_path=eq." + encodeURIComponent(allowed.file_path) + "&status=eq.pending&expires_at=gt." +
      encodeURIComponent(new Date().toISOString()) + "&select=id,expires_at&order=created_at.desc&limit=1", service);
    if (Array.isArray(pendingProposals) && pendingProposals.length) {
      return out({
        success: false, status: "pending_proposal_exists",
        proposal_id: pendingProposals[0].id, expires_at: pendingProposals[0].expires_at,
        error: "A pending proposal already exists for this Agency file. Review, apply, or reject it before generating another.",
      }, 409);
    }

    const insert = await dbPost("ai_task_dispatches", service, {
      request_id: requestId, task_id: task.id, plan_id: task.plan_id, project_id: AGENCY_PROJECT_ID,
      actor_email: actor, agent_slug: "ai-software-engineer", repository: REPOSITORY,
      target_branch: BRANCH, file_path: allowed.file_path, status: "dispatching",
    });
    if (!insert.ok) {
      if (insert.status === 409) {
        const raced = await getDispatch(requestId, actor, service);
        if (raced) return out({
          success: false, status: raced.status, idempotent_replay: true, dispatch_id: raced.id,
          error: "A matching dispatch request already exists. No duplicate request was sent.",
        }, 409);
      }
      const detail = await insert.text().catch(() => "");
      console.error("Dispatch claim failed", JSON.stringify({ status: insert.status, detail: detail.slice(0, 240) }));
      return out({ success: false, error: "Could not claim this dispatch request. No engineer request was sent." }, 503);
    }
    const inserted = await insert.json();
    dispatchRowId = inserted?.[0]?.id || "";
    if (!dispatchRowId) return out({ success: false, error: "Dispatch claim could not be confirmed." }, 503);

    let engineerResponse: Response;
    try {
      engineerResponse = await fetch(url + "/functions/v1/ai-software-engineer", {
        method: "POST",
        headers: { apikey: anon, Authorization: "Bearer " + jwt, "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate_proposal",
          task_title: String(task.title),
          task_description: String(task.description || ""),
          file_path: allowed.file_path,
        }),
        signal: AbortSignal.timeout(135000),
      });
    } catch (error) {
      console.error("Engineer response uncertain", error instanceof Error ? error.name : "unknown");
      return out({
        success: false, status: "dispatching", dispatch_id: dispatchRowId,
        error: "Engineer response was not received. The dispatch is locked to prevent duplicate proposals; manual reconciliation is required.",
      }, 202);
    }

    const engineerBody = await engineerResponse.json().catch(() => ({}));
    if (!engineerResponse.ok || engineerBody.success !== true) {
      const safeFailure = {
        error: typeof engineerBody.error === "string" ? engineerBody.error.slice(0, 500) : "Engineer did not return a successful proposal response.",
        http_status: engineerResponse.status,
      };
      await dbPatch(dispatchRowId, service, { status: "failed", failure_code: "engineer_request_failed", response: safeFailure });
      return out({ success: false, status: "failed", dispatch_id: dispatchRowId, ...safeFailure }, 502);
    }

    const proposalId = uuid(engineerBody.proposal_id);
    const canImplement = engineerBody.can_implement === true && Boolean(proposalId);
    const safeResult = {
      proposal_ready: canImplement,
      can_implement: engineerBody.can_implement === true,
      proposal_id: proposalId || null,
      expires_at: engineerBody.expires_at || null,
      repository: REPOSITORY, branch: BRANCH, file_path: allowed.file_path,
      summary: typeof engineerBody.summary === "string" ? engineerBody.summary.slice(0, 3000) : "",
      risks: Array.isArray(engineerBody.risks) ? engineerBody.risks.slice(0, 20) : [],
      checks_to_run: Array.isArray(engineerBody.checks_to_run) ? engineerBody.checks_to_run.slice(0, 20) : [],
      message: typeof engineerBody.message === "string" ? engineerBody.message.slice(0, 1000) : "",
    };
    await dbPatch(dispatchRowId, service, {
      status: canImplement ? "proposal_ready" : "not_implementable",
      proposal_id: proposalId || null, response: safeResult,
    });
    return out({
      success: true, status: canImplement ? "proposal_ready" : "not_implementable",
      dispatch_id: dispatchRowId, ...safeResult,
      proposed_file_content: canImplement && typeof engineerBody.proposed_file_content === "string"
        ? engineerBody.proposed_file_content : "",
      task_status_changed: false, repository_changed: false, deployment_performed: false,
    });
  } catch (error) {
    console.error("AI task dispatch failed", error instanceof Error ? error.message : "unknown");
    if (dispatchRowId) {
      try {
        const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
        let service = "";
        if (raw) { try { service = JSON.parse(raw)?.default || ""; } catch { /* legacy fallback below */ } }
        service = service || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
        if (service) await dbPatch(dispatchRowId, service, { status: "failed", failure_code: "dispatch_internal_error" });
      } catch (_) { /* preserve fail-closed dispatch claim for manual reconciliation */ }
    }
    return out({ success: false, error: "Task dispatch failed safely. Task status and repository were not changed." }, 500);
  }
});