import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const ADMIN = "shamteally03@gmail.com";
const MAX_BYTES = 100000;

function out(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...cors, "Content-Type": "application/json" },
  });
}
async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return out({ success: false, error: "Method not allowed" }, 405);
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
    const actor = String(user.email || "").toLowerCase();
    if (actor !== ADMIN) return out({ success: false, error: "Not authorized." }, 403);

    const body = await req.json().catch(() => ({}));
    if (body.action !== "review_proposal") {
      return out({ success: false, error: "Use action=review_proposal." }, 400);
    }
    const id = String(body.proposal_id || "");
    const kind = String(body.proposal_type || "");
    if (!/^[0-9a-f-]{36}$/i.test(id) || !["software", "mobile"].includes(kind)) {
      return out({ success: false, error: "Valid proposal_id and proposal_type (software or mobile) are required." }, 400);
    }
    const table = kind === "software" ? "ai_engineer_proposals" : "ai_mobile_engineer_proposals";
    const response = await fetch(url + "/rest/v1/" + table + "?id=eq." + encodeURIComponent(id) +
      "&actor_email=eq." + encodeURIComponent(actor) +
      "&select=id,actor_email,repository,target_branch,file_path,original_sha,proposed_file_content,content_sha256,status,expires_at&limit=1", {
      headers: service.startsWith("sb_secret_")
        ? { apikey: service }
        : { apikey: service, Authorization: "Bearer " + service },
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return out({ success: false, error: "Proposal lookup failed." }, 502);
    const rows = await response.json();
    if (!Array.isArray(rows) || rows.length !== 1) return out({ success: false, error: "Proposal not found for this admin account." }, 404);
    const p = rows[0];
    const content = String(p.proposed_file_content || "");
    const bytes = new TextEncoder().encode(content).length;
    const findings: Array<{severity:string; code:string; message:string}> = [];
    const expectedRepo = kind === "software" ? "Brighton5000/nexbit-technology" : "Brighton5000/nexbit-retail-management";
    const expectedBranch = kind === "software" ? "ai-engineer-v2" : "ai-mobile-engineer-v1";
    const allowedPaths = kind === "software"
      ? new Set(["README.md", "index.html", "admin.html", "dashboard.html"])
      : new Set(["package.json", "app.json", "tsconfig.json", "README.md", "App.tsx", ".gitignore"]);
    const filePath = typeof p.file_path === "string" ? p.file_path : "";
    const validPath = filePath.length > 0 &&
      !filePath.startsWith("/") &&
      !filePath.includes("\\") &&
      !filePath.split("/").some((part: string) => part === "" || part === "." || part === "..") &&
      allowedPaths.has(filePath);
    if (!validPath) findings.push({ severity: "blocker", code: "file_path_not_allowlisted", message: "Proposal file path is not on the selected engineer's exact allowlist." });

    if (p.repository !== expectedRepo || p.target_branch !== expectedBranch) {
      findings.push({ severity: "blocker", code: "scope_mismatch", message: "Repository or branch is outside the configured development scope." });
    }
    if (p.status !== "pending") findings.push({ severity: "blocker", code: "not_pending", message: "Proposal is not in pending state." });
    const expiryMs = typeof p.expires_at === "string" ? Date.parse(p.expires_at) : NaN;
    if (!Number.isFinite(expiryMs) || expiryMs <= Date.now()) {
      findings.push({ severity: "blocker", code: "expired", message: "Proposal has expired or has no valid expiry." });
    }
    if (typeof p.proposed_file_content !== "string" || bytes === 0 || bytes > MAX_BYTES) {
      findings.push({ severity: "blocker", code: "content_size", message: "Proposal content is missing, not text, or exceeds the 100 KB limit." });
    }
    const digest = await sha256(content);
    if (typeof p.content_sha256 !== "string" || !/^[a-f0-9]{64}$/i.test(p.content_sha256) || digest !== p.content_sha256) {
      findings.push({ severity: "blocker", code: "digest_mismatch", message: "Stored content does not match its SHA-256 integrity digest." });
    }
    if (kind === "software" && (!p.original_sha || !/^[a-f0-9]{40}$/.test(p.original_sha))) {
      findings.push({ severity: "blocker", code: "missing_base_sha", message: "Software proposal has no valid original Git blob SHA." });
    }
    if (kind === "mobile" && (!p.original_sha || !/^[a-f0-9]{40}$/.test(p.original_sha))) {
      findings.push({ severity: "blocker", code: "invalid_base_sha", message: "Mobile proposal has no valid original Git blob SHA." });
    }

    const secretPatterns = [
      { code: "private_key", re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/i, message: "Possible private key material detected." },
      { code: "github_token", re: /\bgh[pousr]_[A-Za-z0-9_]{25,}\b/, message: "Possible hard-coded GitHub token detected." },
      { code: "google_api_key", re: /\bAIza[0-9A-Za-z_-]{30,}\b/, message: "Possible hard-coded Google API key detected." },
      { code: "supabase_secret", re: /\b(?:sb_secret_[A-Za-z0-9_-]{20,}|eyJ[A-Za-z0-9_-]{30,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})\b/, message: "Possible Supabase secret or JWT credential detected." },
    ];
    for (const pattern of secretPatterns) {
      if (pattern.re.test(content)) findings.push({ severity: "blocker", code: pattern.code, message: pattern.message });
    }
    const riskyPatterns = [
      { code: "dynamic_eval", re: /\b(?:eval|new Function)\s*\(/, message: "Dynamic code execution pattern requires manual security review." },
      { code: "shell_execution", re: /\b(?:child_process|execSync|spawnSync|Deno\.Command)\b/, message: "Shell or process execution capability requires manual security review." },
      { code: "unsafe_html", re: /dangerouslySetInnerHTML|\.innerHTML\s*=/, message: "Raw HTML injection surface requires manual security review." },
    ];
    for (const pattern of riskyPatterns) {
      if (pattern.re.test(content)) findings.push({ severity: "warning", code: pattern.code, message: pattern.message });
    }
    const blockers = findings.filter(x => x.severity === "blocker");
    return out({
      success: true, reviewer: "NexBit AI Quality Gate", proposal_id: p.id,
      proposal_type: kind, repository: p.repository, target_branch: p.target_branch,
      file_path: p.file_path, proposal_status: p.status, content_bytes: bytes,
      integrity_verified: digest === p.content_sha256,
      result: blockers.length ? "blocked" : findings.length ? "manual_review_required" : "static_checks_passed_manual_review_required",
      findings,
      limitations: [
        "This is a static pre-review only; it does not compile or execute the proposed code.",
        "It does not replace dependency scanning, automated tests, human review, or runtime security testing.",
        "A clean result is not approval and does not apply the proposal."
      ],
      writes_performed: false, proposal_changed: false,
    });
  } catch (error) {
    console.error("NexBit Quality Gate error", error instanceof Error ? error.message : "unknown");
    return out({ success: false, error: "Quality review failed." }, 500);
  }
});