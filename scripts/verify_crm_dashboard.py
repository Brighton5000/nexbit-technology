import subprocess
import tempfile
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CRM = ROOT / "crm.html"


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
    if not CRM.is_file():
        raise SystemExit("FAIL: crm.html is missing")
    html = CRM.read_text(encoding="utf-8")
    parser = InlineScripts()
    parser.feed(html)
    scripts = [part for part in parser.parts if part.strip()]
    if len(scripts) != 1:
        raise SystemExit(f"FAIL: expected one CRM inline script, found {len(scripts)}")
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "crm-inline.js"
        path.write_text(scripts[0], encoding="utf-8")
        result = subprocess.run(
            ["node", "--check", str(path)],
            capture_output=True, text=True, check=False
        )
        if result.returncode:
            raise SystemExit("FAIL: CRM JavaScript syntax error\\n" + result.stderr)

    required = [
        'db.auth.getSession()',
        'ADMIN_EMAIL="shamteally03@gmail.com"',
        'db.from("crm_organizations")',
        'db.from("crm_contacts")',
        'db.from("crm_leads")',
        'db.from("crm_opportunities")',
        'db.from("crm_followups")',
        'db.from("crm_activities")',
        'status:"completed"',
        'No messages were sent.',
        'href="dashboard.html"',
        'aria-label="CRM workspace sections"',
        'id="pipeline"',
        'id="organizations"',
        'id="contacts"',
        'id="leads"',
        'id="opportunities"',
        'id="followups"',
        'id="activities"',
        'role="status" aria-live="polite"',
        '.crm-nav',
        '@media(max-width:650px)',
    ]
    missing = [marker for marker in required if marker not in html]
    if missing:
        raise SystemExit("FAIL: missing CRM integration/safety markers: " + ", ".join(missing))
    forbidden = ["service_role", "SUPABASE_SERVICE_ROLE_KEY", "sendWhatsApp", "sendSMS"]
    present = [marker for marker in forbidden if marker in html]
    if present:
        raise SystemExit("FAIL: forbidden browser-side credential/outreach marker: " + ", ".join(present))
    print("PASS: CRM JavaScript syntax and admin-session gate.")
    print("PASS: organization, contact, lead, opportunity, follow-up and append-only activity integration markers.")
    print("PASS: responsive CRM navigation, seven section anchors and accessible status region.")
    print("PASS: no service-role credential or outbound messaging implementation.")
    print("LIMIT: Static checks only; browser and authenticated database behavior require runtime testing.")


if __name__ == "__main__":
    main()
