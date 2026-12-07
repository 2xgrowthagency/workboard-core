# Workboard packet reference

Start with the [intake guide](intake-guide.md) and the
[task packet template](../templates/task-packet.md). This reference explains
what to validate, how to declare tools, and who owns packet state.

## Packet metadata and validation

New packets use the normalized `packet_schema_version: 2` contract in
`templates/task-packet.md`. It carries dependency and promotion metadata, exact
target lock ownership, immutable execution and QA targets, resolved root/worker/
QA routing, dispatch and callback provenance, creation/visibility/recovery
state, durable QA artifact locations, prior QA continuation proof, publication
receipts, and archive reason.

Every move appends an explicit `backlog`, `ready`, `active`, `qa`, `blocked`,
`review`, `done`, or `archive` transition record. Validate before intake and
before each move:

```bash
node scripts/check-task-packet.mjs <PACKET> \
  --lane <DESTINATION_LANE> --previous-status <CURRENT_LOG_STATE>
```

The check rejects missing, unknown, duplicate, or incompatible state metadata;
malformed or partial transition logs; noncanonical IDs and commit SHAs;
unsupported routes; invalid callbacks, QA paths, or typed receipts;
secret-shaped content; and user-specific absolute paths anywhere in the packet.
Legacy packets are read-only compatible only through an
explicit `--allow-legacy` run. Migrate them to v2 before mutation. See the
[task-packet schema](task-packet-schema.md).

## Tool requirements in task packets

When a task needs browser automation, computer use, Google Drive/Docs, screenshots, or another plugin/skill, declare it in the packet metadata instead of hoping the worker remembers.

Supported fields in `templates/task-packet.md` include:

- `requires_browser`
- `requires_computer_use`
- `requires_google_drive`
- `requires_google_docs`
- `requires_screenshot`
- `required_skills`
- `qa_required`
- `qa_status`
- `backlog_reason`, dependency/promotion fields, and exact target-lock fields
- `target_commit`, generic and QA immutable targets, and prior QA head/result
- `dispatch_mode`, exact live creation surface, callback source/handoff and typed pinned-target proof fields, and repository-associated publication receipts
- `github_pr`, `github_issue`, `root_task_id`, and canonical `worker_thread_id`
- worker task title, creation surface/attempt ID, portable session ID, link, host identity, visibility status/proof, recovery status/pending, callback envelope, and routing blocker fields
- `qa_publish_to_github`, `qa_worker_notification_policy`, and publication receipt fields
- `qa_codex_project`
- `qa_model`
- per-role model, reasoning, `*_model_routing_reason_category`, and optional `*_model_routing_reason_note`
- per-role `*_luna_eligibility` and `*_independent_verification` fields
- `qa_artifacts_dir`
- `qa_thread_id`
- `qa_result`
- `execution_environment`, `resolved_execution_environment`, and
  `execution_environment_reason`
- `cloud_environment_name`, `cloud_readiness`, `cloud_setup_contract`,
  `cloud_network_access`, `cloud_env_vars`, `cloud_secret_names`, and
  `cloud_blocker` (names only; never secret values)
- `task_state_authority`, `linear_issue_key`, and `state_update_policy`
- persistent `root_task_id`, canonical `worker_thread_id`, and per-creation `worker_creation_attempt_id`
- completion callback task/attempt identity, receipt, and error fields

The orchestrator must preflight these before delegation and require proof before routing the packet to `tasks/qa/` or `tasks/review/`.

Validate packet/project routing overrides with
`scripts/check-model-routing.mjs`. It resolves packet, project, and portable
sources in order, rejects unreasoned high escalation, and rejects Luna routes
without exact `bounded_high_volume` eligibility and independent verification.
Unknown, duplicate, missing-value, and misspelled CLI options fail closed.

Portable routing defaults root orchestration, implementation, documentation,
tests, and routine QA to `gpt-5.6-sol` with medium reasoning. Packet overrides
take precedence over project overrides, which take precedence over the portable
default. High reasoning requires one of four machine-recognized task categories:
`high_stakes`, `security_sensitive`, `repeatedly_blocked`, or
`unusually_complex`. `gpt-5.6-luna` requires exact `bounded_high_volume`
eligibility and independent verification.

## Execution environment and state authority

New packets declare model routing and execution intent together. Set
`execution_environment: auto` for normal intake. The resolver prefers a
verified Codex Cloud environment when the project and task allow it, then
falls back to a managed Worktree for Git implementation/QA or Local for host,
GUI, and account-bound work. Explicit or resolved Local requires a reason;
Cloud requires a named environment with `cloud_readiness: ready`.

Repository bootstrap is not hosted-environment proof. The companion
`codex-cloud-ready` plugin creates and verifies repository-owned setup files and
records variable/secret names, while Codex settings still own the hosted
environment, network policy, and secret values.

`task_state_authority` defaults to `workboard`. The Linear-authoritative value is
`linear`, which requires a `linear_issue_key`, a concrete adapter certified
against `scripts/linear-single-writer.mjs`, and single-writer state; there is no
valid Workboard/Linear dual-write mode. See the [Linear adapter contract](linear-single-writer.md) for
stable identity, transaction recovery, execution-state capacity classification,
capacity and lock retention, canonical
worker and verifier readback, callback replay, and required canary proof.
