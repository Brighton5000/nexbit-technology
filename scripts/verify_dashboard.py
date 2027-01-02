import re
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
        self.external = False
        self.parts = []
        self.current = []

    def handle_starttag(self, tag, attrs):
        if tag.lower() == "script":
            self.external = any(k.lower() == "src" for k, _ in attrs)
            self.capture = not self.external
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
    scripts = [s for s in parser.parts if s.strip()]
    if not scripts:
        raise SystemExit("FAIL: no inline JavaScript found")

    with tempfile.TemporaryDirectory() as tmp:
        for i, source in enumerate(scripts, 1):
            path = Path(tmp) / f"inline-{i}.js"
            path.write_text(source, encoding="utf-8")
            result = subprocess.run(["node", "--check", str(path)], capture_output=True, text=True)
            if result.returncode:
                raise SystemExit(f"FAIL: inline script {i} has a JavaScript syntax error\\n{result.stderr}")

    required = [
        'db.functions.invoke("ai-task-dispatch"',
        'db.functions.invoke("ai-quality-gate"',
        "crypto.randomUUID()",
        "No tests were run.",
        "This is a static pre-review, not approval or test evidence.",
    ]
    missing = [item for item in required if item not in html]
    if missing:
        raise SystemExit("FAIL: required Agency HQ safety/integration markers missing: " + ", ".join(missing))

    if "dispatchAgencyTask" not in html or "Generate Agency Proposal" not in html:
        raise SystemExit("FAIL: Agency task proposal action is missing")

    print(f"PASS: {len(scripts)} inline JavaScript block(s) passed Node syntax checks.")
    print("PASS: Agency task dispatch, Quality Gate, unique request ID, and review-only notices are present.")
    print("LIMIT: Static checks only; no authenticated Supabase runtime test or deployment was performed.")

if __name__ == "__main__":
    main()
