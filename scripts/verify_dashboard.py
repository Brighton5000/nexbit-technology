import subprocess
import tempfile
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DASHBOARD = ROOT / "dashboard.html"


class InlineScripts(HTMLParser):
    def __init__(self):
        super().__init__()
        self.capture = False
        self.parts = []
        self.current = []

    def handle_starttag(self, tag, attrs):
        if tag.lower() == "script":
            external = any(key.lower() == "src" for key, _ in attrs)
            self.capture = not external
            self.current = []

    def handle_data(self, data):
        if self.capture:
            self.current.append(data)

    def handle_endtag(self, tag):
        if tag.lower() == "script" and self.capture:
            self.parts.append("".join(self.current))
            self.capture = False
            self.current = []


def main():
    if not DASHBOARD.is_file():
        raise SystemExit("FAIL: dashboard.html is missing")

    html = DASHBOARD.read_text(encoding="utf-8")
    parser = InlineScripts()
    parser.feed(html)
    scripts = [source for source in parser.parts if source.strip()]
    if not scripts:
        raise SystemExit("FAIL: no inline JavaScript found")

    with tempfile.TemporaryDirectory() as tmp:
        for index, source in enumerate(scripts, 1):
            path = Path(tmp) / f"inline-{index}.js"
            path.write_text(source, encoding="utf-8")
            result = subprocess.run(
                ["node", "--check", str(path)],
                capture_output=True,
                text=True,
                check=False,
            )
            if result.returncode:
                raise SystemExit(
                    f"FAIL: inline script {index} has a JavaScript syntax error\\n"
                    f"{result.stderr}"
                )

    required = [
        'db.functions.invoke("ai-task-dispatch"',
        'db.functions.invoke("ai-quality-gate"',
        "crypto.randomUUID()",
        "No tests were run.",
        "This is a static pre-review, not approval or test evidence.",
        "dispatchAgencyTask",
        "Generate Agency Proposal",
        "30511efb-84d2-45f2-ad0a-e2ff48d63366",
        'id="aiPlansCount"',
        'id="aiTasksCount"',
        'id="aiTasksCompletedCount"',
        'id="aiTasksAttentionCount"',
        'db.from("ai_project_tasks").select("id,plan_id,status")',
        'class="workspace"',
        'class="sidebar-nav"',
        'id="overview"',
        'id="requests"',
        'id="projects"',
        'id="orchestrator"',
        'id="agency-operations"',
        'id="agencyPlansTotal"',
        'id="agencyTasksTotal"',
        'id="agencyProposalsTotal"',
        'id="agencyDispatchesTotal"',
        'id="agencyRecentAudit"',
        'id="refreshAgencySummary"',
        'action:"dashboard_summary"',
        'function loadAgencyHqSummary()',
        'id="orchestratorVersion"',
        'id="orchestratorAgentCount"',
        'id="orchestratorProjectCount"',
        'class="orchestrator-metrics"',
        'class="orchestrator-columns"',
        'agent runtime health was not tested',
        'does not dispatch tasks, generate code, modify projects, commit files, or deploy software',
        'id="project-manager"',
        'id="pmProjectsCount"',
        'id="pmDraftsCount"',
        'id="pmApprovedCount"',
        'id="pmTasksCount"',
        'pm-workspace',
        'class="pm-metrics"',
        'class="pm-safety-pill"',
        'class="pm-table"',
        'function renderAiProjectManager(projects,plans,tasks)',
        'pm-status-approved',
        'pm-status-draft',
        'id="engineering"',
        'id="services"',
        'aria-live="polite"',
        '@media(max-width:760px)',
        'assets/nexbit-logo.svg',
    ]
    missing = [marker for marker in required if marker not in html]
    if missing:
        raise SystemExit(
            "FAIL: required Agency HQ integration/safety markers missing: "
            + ", ".join(missing)
        )

    print(f"PASS: {len(scripts)} inline JavaScript block(s) passed Node syntax checks.")
    print("PASS: Agency task allowlist, dispatch, unique request ID and Quality Gate hooks found.")
    print("PASS: Project Manager summary metrics, plan queue and approval-state presentation found.")
    print("LIMIT: Static checks only; no authenticated Supabase runtime test or deployment.")


if __name__ == "__main__":
    main()
