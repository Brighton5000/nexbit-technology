// Development/test adapter for the Agency HQ dashboard summary.
// Production Orchestrator uses the same getAgencyDashboardSummary implementation.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { getAgencyDashboardSummary } from "../functions/ai-orchestrator/agency-dashboard-summary.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const ADMIN_EMAIL = "shamteally03@gmail.com";

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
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

export async function handleAgencyDashboardSummary(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey = readConfiguredKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
  const secretKey = readConfiguredKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
  const token = req.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!supabaseUrl || !publishableKey || !secretKey) {
    return json({ success: false, error: "Server configuration unavailable." }, 503);
  }
  if (!token) return json({ success: false, error: "Authentication required." }, 401);

  try {
    const auth = await fetch(supabaseUrl + "/auth/v1/user", {
      headers: { apikey: publishableKey, Authorization: "Bearer " + token },
      signal: AbortSignal.timeout(10000),
    });
    if (!auth.ok) return json({ success: false, error: "Invalid session." }, 401);
    const user = await auth.json();
    if ((user.email || "").toLowerCase() !== ADMIN_EMAIL) {
      return json({ success: false, error: "Not authorized." }, 403);
    }

    const summary = await getAgencyDashboardSummary(supabaseUrl, secretKey);
    const status = typeof summary.status === "number" ? summary.status : 200;
    if (summary.success !== true) {
      return json({ success: false, error: typeof summary.error === "string" ? summary.error : "Summary unavailable." }, status);
    }
    return json(summary);
  } catch (error) {
    console.error("Agency dashboard summary failed:", error instanceof Error ? error.message : "unknown");
    return json({ success: false, error: "Unable to load Agency HQ summary." }, 500);
  }
}