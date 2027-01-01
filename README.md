# nexbit-technology

Official website for NexBit Technology

## NexBit AI Software Engineer Guidelines & Improvements

### 1. Safety & Sandboxing
- **Least Privilege Execution**: Run automated agent tasks with minimal required permissions and avoid direct push permissions to protected branches.
- **Secret Protection**: Implement pre-commit scans (e.g., Gitleaks) to prevent accidental commit of tokens, API keys, or private environment variables.
- **Safe Fallbacks**: Ensure tasks with missing context fail closed (`can_implement: false`) rather than guessing.
- **Secure File Handling & Path Validation**: Enforce strict path canonicalization and validation to prevent path traversal vulnerabilities when reading or writing repository files.

### 2. Reliability & Quality Assurance
- **Deterministic Environments**: Pin runtime environments and dependency versions across CI workflows to avoid drift.
- **Automated Verification**: Enforce standard linting, static typing, and automated unit testing pipelines before any proposal review.
- **Review Verification**: Require machine-verifiable checklists (`checks_to_run`) and clear risk statements for each automated change proposal.
- **GitHub API Error Handling & Retry Logic**: Implement exponential backoff and rate-limit awareness for all GitHub API interactions to handle transient network and service issues gracefully.
- **Gemini API Reliability & Timeout Handling**: Set explicit timeouts, fallback strategies, and robust error handling for calls to the Gemini API to maintain agent responsiveness.

### 3. Maintainability & Operability
- **Scoped PRs**: Keep changes modular and focused to simplify human code review and rollback.
- **Non-Production Isolation**: Keep internal AI tooling, tests, and task definitions isolated from production customer-facing assets.
- **Clear Documentation**: Maintain up-to-date documentation on repository architecture, conventions, and agent interfaces.
- **Clear Error Messages & System Logging**: Ensure all agent exceptions produce actionable error messages and structured logs for easier debugging and auditing.
