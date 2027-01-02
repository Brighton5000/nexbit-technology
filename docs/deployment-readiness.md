# NexBit AI Agency — Deployment Readiness

## Current state

The Agency dashboard and engineering controls are being developed on `ai-engineer-v2`. The default branch `main` remains separate. The development pull request is still draft and must not be merged as part of routine engineering work.

## Release blockers

- The repository currently has no verified hosting configuration for the dashboard.
- No production deployment workflow has been verified.
- A protected GitHub Environment with required human reviewers has not been verified or configured.
- Authenticated Supabase runtime tests for Orchestrator, Task Dispatch and Quality Gate are still outstanding.
- End-to-end validation of the dashboard against the live Supabase project is still outstanding.

## Preflight

CI runs `scripts/check_deployment_readiness.py`. It checks required static files and scans browser-served HTML for selected high-risk secret patterns. It also reports whether a hosting target and an explicit approval gate are identifiable.

The expected current result is `BLOCKED` because the hosting target and protected release approval have not yet been established. This is an intentional safety state, not a failed deployment.

## Release policy

Do not merge the draft pull request, change `main`, or deploy the Agency dashboard until the hosting target is confirmed, the approval gate is configured, runtime checks pass, and a human explicitly approves the release.
