import { assertEquals, assertStringIncludes, assert } from "jsr:@std/assert";
import { afterEach, beforeEach, describe, it } from "jsr:@std/testing/bdd";
import { handleAgencyDashboardSummary } from "../../supabase/drafts/agency-dashboard-summary.ts";

const SUPABASE_URL = "https://nexbit-test.supabase.co";
const PROJECT_ID = "df4a43d0-4987-45d3-9eca-08d428a86b82";
const RETAIL_PROJECT_ID = "fc914133-0d91-4c15-9727-9225377945f1";
const PROPOSAL_ID = "proposal-agency-001";

const originalFetch = globalThis.fetch;
const originalEnv = {
  url: Deno.env.get("SUPABASE_URL"),
  anon: Deno.env.get("SUPABASE_ANON_KEY"),
  service: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
  publishableKeys: Deno.env.get("SUPABASE_PUBLISHABLE_KEYS"),
  secretKeys: Deno.env.get("SUPABASE_SECRET_KEYS"),
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function installFetchMock(options: { emptyDispatches?: boolean } = {}) {
  const requests: Array<{ url: string; method: string; authorization: string | null }> = [];
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const requestUrl = input instanceof Request ? input.url : input.toString();
    const url = new URL(requestUrl);
    const method = init?.method || (input instanceof Request ? input.method : "GET");
    const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
    requests.push({
      url: requestUrl,
      method,
      authorization: headers.get("Authorization"),
    });

    if (url.pathname === "/auth/v1/user") {
      const token = (headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      if (token === "valid-admin-token") return json({ id: "admin-user", email: "shamteally03@gmail.com" });
      if (token === "valid-other-token") return json({ id: "other-user", email: "someone@example.com" });
      return json({ message: "Invalid JWT" }, 401);
    }

    if (url.pathname.startsWith("/rest/v1/")) {
      if (method !== "GET") return json({ message: "Writes are forbidden in this test" }, 405);
      const table = url.pathname.split("/").pop();
      if (table === "projects") {
        assertEquals(url.searchParams.get("id"), "eq." + PROJECT_ID);
        return json([{ id: PROJECT_ID, project_name: "NexBit AI Agency HQ", service_type: "Internal Product Development", status: "in_progress" }]);
      }
      if (table === "ai_project_plans") {
        assertEquals(url.searchParams.get("project_id"), "eq." + PROJECT_ID);
        return json([{ id: "plan-agency-001", status: "in_progress" }]);
      }
      if (table === "ai_project_tasks") {
        return json([{ id: "task-1", status: "in_progress" }]);
      }
      if (table === "ai_task_dispatches") {
        assertEquals(url.searchParams.get("project_id"), "eq." + PROJECT_ID);
        if (options.emptyDispatches) return json([]);
        return json([{
          id: "dispatch-agency-001",
          status: "proposal_ready",
          proposal_id: PROPOSAL_ID,
          repository: "Brighton5000/nexbit-technology",
          target_branch: "ai-engineer-v2",
          file_path: "dashboard.html",
          created_at: "2027-01-02T10:00:00.000Z",
        }]);
      }
      if (table === "ai_engineer_proposals") {
        assertEquals(url.searchParams.get("id"), "in.(" + PROPOSAL_ID + ")");
        return json([{
          id: PROPOSAL_ID,
          status: "pending_review",
          created_at: "2027-01-02T10:01:00.000Z",
          expires_at: null,
          applied_at: null,
          commit_sha: null,
        }]);
      }
      if (table === "ai_engineer_audit") {
        assertEquals(url.searchParams.get("proposal_id"), "in.(" + PROPOSAL_ID + ")");
        return json([{
          created_at: "2027-01-02T10:02:00.000Z",
          action: "proposal_created",
          repository: "Brighton5000/nexbit-technology",
          target_branch: "ai-engineer-v2",
          file_path: "dashboard.html",
        }]);
      }
      throw new Error("Unexpected table request: " + table);
    }
    throw new Error("Unexpected network request: " + requestUrl);
  };
  return requests;
}

function request(token?: string) {
  return new Request("https://nexbit-test.functions.supabase.co/agency-dashboard-summary", {
    method: "POST",
    headers: token ? { Authorization: "Bearer " + token } : {},
  });
}

describe("Agency HQ dashboard summary handler", () => {
  beforeEach(() => {
    Deno.env.set("SUPABASE_URL", SUPABASE_URL);
    Deno.env.set("SUPABASE_PUBLISHABLE_KEYS", JSON.stringify({ default: "test-publishable-key" }));
    Deno.env.set("SUPABASE_SECRET_KEYS", JSON.stringify({ default: "test-secret-key" }));
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries({
      SUPABASE_URL: originalEnv.url,
      SUPABASE_ANON_KEY: originalEnv.anon,
      SUPABASE_SERVICE_ROLE_KEY: originalEnv.service,
      SUPABASE_PUBLISHABLE_KEYS: originalEnv.publishableKeys,
      SUPABASE_SECRET_KEYS: originalEnv.secretKeys,
    })) {
      if (value === undefined) Deno.env.delete(key);
      else Deno.env.set(key, value);
    }
  });

  it("rejects a missing session before any database access", async () => {
    const requests = installFetchMock();
    const response = await handleAgencyDashboardSummary(request());
    assertEquals(response.status, 401);
    assertEquals(requests.length, 0);
  });

  it("rejects an invalid JWT before any database access", async () => {
    const requests = installFetchMock();
    const response = await handleAgencyDashboardSummary(request("invalid-token"));
    assertEquals(response.status, 401);
    assertEquals(requests.length, 1);
    assertStringIncludes(requests[0].url, "/auth/v1/user");
  });

  it("rejects a valid non-admin user before any database access", async () => {
    const requests = installFetchMock();
    const response = await handleAgencyDashboardSummary(request("valid-other-token"));
    assertEquals(response.status, 403);
    assertEquals(requests.length, 1);
  });

  it("returns only Agency HQ summary data and uses GET-only database requests", async () => {
    const requests = installFetchMock();
    const response = await handleAgencyDashboardSummary(request("valid-admin-token"));
    assertEquals(response.status, 200);
    const body = await response.json();

    assertEquals(body.success, true);
    assertEquals(body.scope, "agency_hq");
    assertEquals(body.project.id, PROJECT_ID);
    assertEquals(body.dispatches.total, 1);
    assertEquals(body.proposals.total, 1);
    assertEquals(body.recent_audit.length, 1);
    assertEquals(body.agent_runtime_health, "not_verified");
    assertEquals(body.read_only, true);
    assertEquals(body.customer_projects_included, false);

    const serialized = JSON.stringify(body);
    assert(!serialized.includes("MUST_NOT_BE_RETURNED"));
    assert(!serialized.includes("private@example.com"));
    assert(!serialized.includes("proposed_file_content"));
    const proposalRequest = requests.find((r) => r.url.includes("ai_engineer_proposals"));
    const auditRequest = requests.find((r) => r.url.includes("ai_engineer_audit"));
    assert(proposalRequest);
    assert(auditRequest);
    assert(!proposalRequest.url.includes("proposed_file_content"));
    assert(!auditRequest.url.includes("details"));
    assert(!auditRequest.url.includes("actor_email"));
    assert(requests.filter((r) => r.url.includes("/rest/v1/")).every((r) => r.method === "GET"));
    assert(requests.some((r) => r.url.includes("ai_task_dispatches") &&
      r.url.includes("project_id=eq." + PROJECT_ID)));
    assert(!requests.some((r) => r.url.includes(RETAIL_PROJECT_ID)));
  });

  it("handles an empty Agency HQ dispatch set without reading proposals or audit rows", async () => {
    const requests = installFetchMock({ emptyDispatches: true });
    const response = await handleAgencyDashboardSummary(request("valid-admin-token"));
    assertEquals(response.status, 200);
    const body = await response.json();
    assertEquals(body.dispatches.total, 0);
    assertEquals(body.proposals.total, 0);
    assertEquals(body.recent_audit.length, 0);
    assert(!requests.some((r) => r.url.includes("ai_engineer_proposals")));
    assert(!requests.some((r) => r.url.includes("ai_engineer_audit")));
  });
});
