import subprocess
import tempfile
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PAGE = ROOT / "agent-dispatch.html"


class InlineScripts(HTMLParser):
    def __init__(self):
        super().__init__()
        self.capture = False
        self.parts = []
        self.current = []

    def handle_starttag(self, tag, attrs):
        if tag.lower() == "script":
            self.capture = not any(key.lower() == "src" for key, _ in attrs)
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
    if not PAGE.is_file():
        raise SystemExit("FAIL: agent-dispatch.html is missing")
    html = PAGE.read_text(encoding="utf-8")
    parser = InlineScripts()
    parser.feed(html)
    scripts = [part for part in parser.parts if part.strip()]
    if len(scripts) != 1:
        raise SystemExit(f"FAIL: expected one inline script, found {len(scripts)}")
    with tempfile.TemporaryDirectory() as tmp:
        js = Path(tmp) / "agent-dispatch.js"
        js.write_text(scripts[0], encoding="utf-8")
        result = subprocess.run(["node", "--check", str(js)], capture_output=True, text=True, check=False)
        if result.returncode:
            raise SystemExit("FAIL: Agent Dispatch JavaScript syntax error\\n" + result.stderr)

    required = [
        'db.functions.invoke("ai-task-dispatch"',
        'db.functions.invoke("ai-quality-gate"',
        'proposal_type:"software"',
        'class="qualityBtn secondary"',
        'Run static Quality Gate',
        'crypto.randomUUID()',
        'verified?.user?.email?.toLowerCase()!=="shamteally03@gmail.com"',
        'not approval, test evidence, code application or deployment',
        'proposal only; no code will be applied or deployed.',
        'does not apply code, change task status, merge to main, or deploy.',
    ]
    missing = [marker for marker in required if marker not in html]
    if missing:
        raise SystemExit("FAIL: missing dispatch/Quality Gate safety markers: " + ", ".join(missing))
    forbidden = ["SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS", "service_role"]
    present = [marker for marker in forbidden if marker in html]
    if present:
        raise SystemExit("FAIL: server credential marker found in browser page: " + ", ".join(present))
    print("PASS: Agent Dispatch inline JavaScript syntax.")
    print("PASS: admin authentication, allowlisted proposal dispatch and static Quality Gate review markers.")
    print("PASS: explicit no-apply/no-deploy boundary and no server-side credentials in browser.")
    print("LIMIT: Static checks only; signed-in runtime and Cloudflare Preview verification remain separate.")


if __name__ == "__main__":
    main()
