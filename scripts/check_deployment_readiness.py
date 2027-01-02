import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PUBLIC_FILES = ["index.html", "admin.html", "dashboard.html", "crm.html", "assets/nexbit-logo.svg", "assets/nexbit-mark.svg"]
HOST_CONFIGS = ["vercel.json", "netlify.toml", "firebase.json"]
WORKFLOWS = ROOT / ".github" / "workflows"

SECRET_PATTERNS = {
    "service_role_reference": re.compile(r"service_role|SUPABASE_SERVICE_ROLE_KEY", re.I),
    "private_key": re.compile(r"-----BEGIN (?:RSA )?PRIVATE KEY-----"),
    "github_token": re.compile(r"gh[pousr]_[A-Za-z0-9_]{20,}"),
    "stripe_live_key": re.compile(r"sk_live_[A-Za-z0-9]{16,}"),
}


def main():
    checks = []
    missing_files = [name for name in PUBLIC_FILES if not (ROOT / name).is_file()]
    checks.append({
        "name": "required_static_files",
        "passed": not missing_files,
        "details": {"missing": missing_files},
    })

    findings = []
    for name in PUBLIC_FILES:
        path = ROOT / name
        if not path.is_file():
            continue
        content = path.read_text(encoding="utf-8", errors="replace")
        for label, pattern in SECRET_PATTERNS.items():
            if pattern.search(content):
                findings.append({"file": name, "type": label})
    checks.append({
        "name": "browser_secret_pattern_scan",
        "passed": not findings,
        "details": {"findings": findings},
    })

    configured_hosts = [name for name in HOST_CONFIGS if (ROOT / name).is_file()]
    deployment_workflows = []
    if WORKFLOWS.is_dir():
        deployment_workflows = [
            str(path.relative_to(ROOT))
            for path in WORKFLOWS.glob("*.y*ml")
            if re.search(r"(?:vercel\s+deploy|netlify\s+deploy|firebase\s+deploy|wrangler\s+deploy|actions/deploy-pages|peaceiris/actions-gh-pages|cloudflare/pages-action|amondnet/vercel-action|FirebaseExtended/action-hosting-deploy)", path.read_text(encoding="utf-8", errors="replace"), re.I)
        ]

    checks.append({
        "name": "deployment_target_identified",
        "passed": bool(configured_hosts or deployment_workflows),
        "details": {
            "hosting_config_files": configured_hosts,
            "deployment_workflows": deployment_workflows,
            "note": "A hosting target and its deployment mechanism must be verified before release.",
        },
    })

    checks.append({
        "name": "explicit_release_approval",
        "passed": False,
        "details": {
            "note": "A protected GitHub Environment with required reviewers has not been verified or configured.",
        },
    })

    blocked = any(not check["passed"] for check in checks)
    report = {
        "project": "NexBit AI Agency",
        "branch_scope": "ai-engineer-v2",
        "status": "BLOCKED" if blocked else "READY_FOR_MANUAL_RELEASE_REVIEW",
        "release_allowed": False,
        "checks": checks,
        "limitations": [
            "This is a static preflight only.",
            "It does not deploy, merge, change production, or prove runtime health.",
            "A successful preflight does not replace a human release approval.",
        ],
    }

    output = ROOT / "test-evidence" / "deployment-readiness.json"
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))
    print(f"Deployment readiness: {report['status']}")


if __name__ == "__main__":
    main()
