# NexBit AI Agency — Release Readiness Runbook

Scope: internal Agency HQ dashboard and CRM on `ai-engineer-v2`.

## Current release rule

Do not merge, deploy, or change production until the founder explicitly approves the release and the deployment target is verified. Passing CI is not deployment approval.

## 1. Confirm the actual hosting source

In the GitHub repository settings, open **Pages** and record:
- Whether Pages is enabled.
- The exact publishing source (branch/folder or GitHub Actions).
- The published URL and latest deployed commit, if shown.

Do not assume that an existing Pages URL is serving `ai-engineer-v2`. Confirm whether it serves `main` or another source. Do not change the Pages source as part of this checklist.

## 2. Confirm the release protection

In **Settings → Environments**, inspect or create the `production` environment:
- Required reviewers must be enabled.
- Restrict deployment branches to the intended release branch.
- Keep deployment secrets scoped to the environment and never commit them to the repository.

The current GitHub connector has not verified or configured these settings. A repository administrator must complete this step in GitHub.

## 3. Validate before release

- Confirm the intended commit and review its diff.
- Confirm CI passes, including JavaScript syntax, CRM static safety checks, database migration contract checks, unit tests, and browser secret scanning.
- The browser secret scan must include `crm.html` as well as the public dashboard pages.
- Verify that browser code uses only the Supabase publishable/anon key. Never expose a service-role key.
- Confirm the Supabase admin-only RLS policies remain enabled.
- Run authenticated browser tests with the designated admin account after a staging deployment.
- Verify unauthorized sessions cannot access CRM data, and that create/read/update flows work as intended.
- Confirm no outbound email, SMS, WhatsApp, payment collection, or other external side effects are enabled unintentionally.

## 4. Release and post-release checks

Only after the founder's explicit approval:
- Use the verified deployment mechanism and protected environment.
- Record the deployed commit and deployment URL.
- Verify login, dashboard navigation, CRM organization/contact/lead/opportunity/follow-up flows, and sign-out.
- Check browser console/network errors and Supabase logs.
- If checks fail, stop and use the documented rollback procedure; do not improvise a production database rollback.

## Known limitations

The current workflow performs static preflight and tests; it does not prove browser runtime health or authorize release. The hosting source and protected production environment still require verification in GitHub settings.
