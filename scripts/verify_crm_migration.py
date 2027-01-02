import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "supabase/migrations/20270102160000_crm_phase1_foundation.sql"
SECURITY_CHECKS = ROOT / "supabase/tests/crm_phase1_catalog_checks.sql"

TABLES = [
    "crm_organizations",
    "crm_contacts",
    "crm_leads",
    "crm_opportunities",
    "crm_activities",
    "crm_followups",
]
ADMIN_EMAIL = "shamteally03@gmail.com"


def main():
    failures = []
    if not MIGRATION.is_file():
        failures.append("CRM Phase 1 migration file is missing")
    if not SECURITY_CHECKS.is_file():
        failures.append("CRM Phase 1 catalog-check SQL is missing")
    if failures:
        raise SystemExit("\n".join(failures))

    sql = MIGRATION.read_text(encoding="utf-8")
    catalog_sql = SECURITY_CHECKS.read_text(encoding="utf-8")

    required = {
        "transaction begins": bool(re.search(r"^\s*begin\s*;", sql, re.I | re.M)),
        "transaction commits": sql.rstrip().lower().endswith("commit;"),
        "all six CRM tables declared": all(
            re.search(rf"create\s+table\s+public\.{name}\b", sql, re.I)
            for name in TABLES
        ),
        "RLS enabled on all six tables": len(
            re.findall(r"alter\s+table\s+public\.crm_\w+\s+enable\s+row\s+level\s+security", sql, re.I)
        ) == len(TABLES),
        "anonymous and public table privileges revoked": bool(
            re.search(r"revoke\s+all\s+on\s+table[\s\S]+?from\s+public\s*,\s*anon\s*,\s*authenticated", sql, re.I)
        ),
        "admin identity is consistent": (
            ADMIN_EMAIL in sql
            and "shamte03@gmail.com" not in sql
            and sql.count("(select auth.jwt()) ->> 'email'") == 27
        ),
        "source request is uniquely linked": "crm_leads_source_request_uidx" in sql and "where source_request_id is not null" in sql,
        "activities and follow-ups cannot cross-link another lead's opportunity": (
            "crm_activities_opportunity_lead_fk" in sql
            and "crm_followups_opportunity_lead_fk" in sql
            and "crm_opportunities_id_lead_unique" in sql
        ),
        "explicit admin policies cover each operation": (
            len(re.findall(r"create\s+policy\s+crm_\w+_admin_(?:select|insert|update|delete)", sql, re.I)) == 22
            and not re.search(r"for\s+all", sql, re.I)
        ),
        "activity history is insert-only for authenticated users": bool(
            re.search(r"grant\s+select\s*,\s*insert\s+on\s+table\s+public\.crm_activities\s+to\s+authenticated", sql, re.I)
        ),
        "read-only catalog security checks included": (
            "relrowsecurity" in catalog_sql
            and "has_table_privilege" in catalog_sql
            and "crm_activities_opportunity_lead_fk" in catalog_sql
            and "crm_followups_opportunity_lead_fk" in catalog_sql
            and "'TRUNCATE'" in catalog_sql
            and "count(*) from pg_policies" in catalog_sql
            and "cmd = 'ALL'" in catalog_sql
        ),
        "no destructive table operations": not re.search(
            r"\b(drop\s+table|truncate\s+table|delete\s+from\s+public\.crm_|disable\s+row\s+level\s+security)\b",
            sql,
            re.I,
        ),
    }

    for name, passed in required.items():
        print(f"{'PASS' if passed else 'FAIL'}: {name}")
        if not passed:
            failures.append(name)

    if failures:
        raise SystemExit(f"CRM migration contract failed: {', '.join(failures)}")
    print("CRM migration contract: PASS (static checks only; SQL was not executed).")


if __name__ == "__main__":
    main()
