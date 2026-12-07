# Workboard packet reference

Start with the [intake guide](intake-guide.md) and the
[task packet template](../templates/task-packet.md). This reference covers
packet validation, declared metadata fields, model routing, and execution or
state-authority settings.

## Packet metadata and validation

New packets use `packet_schema_version: 2` from `templates/task-packet.md`. Each
packet tracks dependencies and promotion rules, exact target-lock ownership,
immutable build and QA targets, per-role routing, dispatch and callback
provenance, creation/visibility/recovery state, QA artifact paths, prior QA
continuation proof, publication receipts, and archive reasons.

Every lane move appends an explicit `backlog`, `ready`, `active`, `qa`,
`blocked`, `review`, `done`, or `archive` transition entry. Validate before
intake and before each move:

```bash
node scripts/check-task-packet.mjs <PACKET> \
  --lane <DESTINATION_LANE> --previous-status <CURRENT_LOG_STATE>
```

The validator fails closed on missing, unknown, duplicate, or incompatible
fields; malformed transition logs; noncanonical IDs or commit SHAs; unsupported
routes; invalid callbacks, QA paths, or typed receipts; secret-shaped strings;
and user-specific absolute paths anywhere in the file. Legacy packets are
read-only compatible via `--allow-legacy` and must be migrated to v2 before
mutation (see [task-packet-schema.md](task-packet-schema.md)).

## Tool requirements in task packets

Declare required tools and verification policy in packet frontmatter rather than
assuming a worker will guess them. `templates/task-packet.md` covers:

- **Tool and skill requirements:** `requires_browser`, `requires_computer_use`,
  `requires_google_drive`, `requires_google_docs`, `requires_screenshot`, and
  `required_skills`.
- **Queue, targets, and locks:** `backlog_reason`, dependency/promotion fields,
  exact target-lock fields, `target_commit`, immutable build/QA target fields,
  `github_pr`, and `github_issue`.
- **Worker visibility, recovery, and callbacks:** persistent `root_task_id`,
  canonical `worker_thread_id`, `worker_creation_attempt_id`, `dispatch_mode`,
  live creation surface, worker task title/link/host identity, portable session
  ID, visibility status and proof, recovery status/pending, routing blockers,
  and completion callback identity, envelope, receipt, and error fields.
- **QA and publication:** `qa_required`, `qa_status`, `qa_codex_project`,
  `qa_artifacts_dir`, `qa_thread_id`, `qa_result`, prior QA head/result,
  `qa_publish_to_github`, `qa_worker_notification_policy`, and publication
  receipts.
- **Model routing:** per-role `*_model` (including `qa_model`), `*_reasoning`,
  `*_model_routing_reason_category`, optional `*_model_routing_reason_note`,
  `*_luna_eligibility`, and `*_independent_verification`.
- **Execution environment and state authority:** `execution_environment`,
  `resolved_execution_environment`, `execution_environment_reason`,
  `cloud_environment_name`, `cloud_readiness`, `cloud_setup_contract`,
  `cloud_network_access`, `cloud_env_vars`, `cloud_secret_names` (names only;
  never secret values), `cloud_blocker`, `task_state_authority`,
  `linear_issue_key`, and `state_update_policy`.

The orchestrator preflights these requirements before delegation and requires
proof before routing to `tasks/qa/` or `tasks/review/`.

**Model routing rules.** Use the configured model and reasoning for each role.
Resolve packet overrides first, project overrides second, and portable defaults
last.
- `high` reasoning requires one of four machine-recognized categories:
  `high_stakes`, `security_sensitive`, `repeatedly_blocked`, or
  `unusually_complex`.
- Where the route requires the eligibility gate, validate exact
  `bounded_high_volume` and independent verification.

Validate overrides with `scripts/check-model-routing.mjs` (unknown, duplicate,
missing-value, or misspelled CLI options fail closed).

## Execution environment and state authority

Set `execution_environment: auto` for normal intake. Resolution prefers a ready
Codex Cloud environment when the project and task allow it, then falls back to a
managed Worktree for Git implementation/QA or Local for host, GUI, and
account-bound work. Explicit or resolved Local requires a reason; Cloud requires
a named environment with `cloud_readiness: ready`.

Repository bootstrap is not hosted-environment proof. The companion
`codex-cloud-ready` plugin creates and verifies repo-owned setup files and
variable/secret names, while Codex settings still own the hosted environment,
network policy, and secret values.

GitHub issues are the default work record for issue-first adopters. The
`task_state_authority` field governs packet execution and defaults to
`workboard`.

Linear is retired as a default state authority. Existing adopters can
explicitly configure the legacy `linear` mode with a `linear_issue_key` and a
concrete adapter certified against `scripts/linear-single-writer.mjs`. Use a
single writer for state updates. See the
[legacy Linear adapter contract](linear-single-writer.md) for stable identity,
transaction recovery, execution-state capacity classification, lock retention,
canonical readback, callback replay, and canary proof.
