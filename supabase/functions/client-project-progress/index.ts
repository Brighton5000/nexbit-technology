import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function out(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
function configuredKey(modernEnv: string, legacyEnv: string): string | undefined {
  const raw = Deno.env.get(modernEnv);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.default === "string" && parsed.default.length > 0) return parsed.default;
    } catch { /* legacy fallback during migration */ }
  }
  return Deno.env.get(legacyEnv) || undefined;
}
async function dbGet(path: string, secret: string) {
  const response = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/" + path, {
    headers: secret.startsWith("sb_secret_")
      ? { apikey: secret }
      : { apikey: secret, Authorization: "Bearer " + secret },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("Database read failed: " + response.status);
  return await response.json();
}
function inFilter(values: string[]) {
  return "(" + values.map(v => '"' + v.replace(/"/g, "") + '"').join(",") + ")";
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return out({ success: false, error: "Method not allowed." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const publishable = configuredKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
    const secret = configuredKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
    const authHeader = req.headers.get("Authorization") || "";
    const jwt = authHeader.replace(/^Bearer\s+/i, "");
    if (!url || !publishable || !secret) return out({ success: false, error: "Server configuration missing." }, 503);
    if (!jwt || jwt === authHeader) return out({ success: false, error: "Authentication required." }, 401);

    const auth = await fetch(url + "/auth/v1/user", {
      headers: { apikey: publishable, Authorization: "Bearer " + jwt },
      signal: AbortSignal.timeout(10000),
    });
    if (!auth.ok) return out({ success: false, error: "Invalid session." }, 401);
    const user = await auth.json();
    const email = String(user.email || "").trim().toLowerCase();
    if (!email || !user.id) return out({ success: false, error: "A verified account email is required." }, 403);

    const body = await req.json().catch(() => ({}));
    if (body.action !== "get_progress") return out({ success: false, error: "Unsupported action." }, 400);

    const clients = await dbGet("clients?email=ilike." + encodeURIComponent(email) + "&select=id&limit=50", secret);
    if (!Array.isArray(clients) || clients.length === 0) {
      return out({ success: true, projects: [], milestones: [], tasks: [], message: "No projects are linked to this account." });
    }
    const clientIds = clients.map((c: Record<string, unknown>) => String(c.id || "")).filter((id: string) => /^[0-9a-f-]{36}$/i.test(id));
    if (!clientIds.length) return out({ success: true, projects: [], milestones: [], tasks: [] });

    const projects = await dbGet("projects?client_id=in." + inFilter(clientIds) +
      "&select=id,project_name,service_type,status,start_date,target_date,created_at&order=created_at.desc&limit=100", secret);
    if (!Array.isArray(projects) || projects.length === 0) {
      return out({ success: true, projects: [], milestones: [], tasks: [], message: "No projects are linked to this account." });
    }
    const projectIds = projects.map((p: Record<string, unknown>) => String(p.id || "")).filter((id: string) => /^[0-9a-f-]{36}$/i.test(id));
    const [milestones, tasks] = await Promise.all([
      dbGet("project_milestones?project_id=in." + inFilter(projectIds) +
        "&select=id,project_id,title,description,sequence_no,status,due_date,completed_at&order=sequence_no.asc", secret),
      dbGet("project_tasks?project_id=in." + inFilter(projectIds) +
        "&is_client_visible=eq.true&select=id,project_id,milestone_id,title,description,task_type,status,due_date,updated_at&order=updated_at.desc", secret),
    ]);
    const safeProjects = projects.map((p: Record<string, unknown>) => {
      const ms = Array.isArray(milestones) ? milestones.filter((m: Record<string, unknown>) => m.project_id === p.id) : [];
      const ts = Array.isArray(tasks) ? tasks.filter((t: Record<string, unknown>) => t.project_id === p.id) : [];
      return {
        project_id: p.id, project_name: p.project_name, service_type: p.service_type,
        project_status: p.status, start_date: p.start_date, target_date: p.target_date,
        milestone_count: ms.length,
        completed_milestone_count: ms.filter((m: Record<string, unknown>) => m.status === "completed").length,
        visible_task_count: ts.length,
        completed_visible_task_count: ts.filter((t: Record<string, unknown>) => t.status === "completed").length,
      };
    });
    return out({
      success: true, projects: safeProjects,
      milestones: Array.isArray(milestones) ? milestones : [],
      tasks: Array.isArray(tasks) ? tasks : [],
      privacy: "Only project progress and explicitly client-visible tasks are returned. Internal assignments, budgets, private notes, design preferences and execution events are excluded.",
    });
  } catch (error) {
    console.error("Client project progress error", error instanceof Error ? error.message : "unknown");
    return out({ success: false, error: "Project progress is temporarily unavailable." }, 500);
  }
});