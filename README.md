# Workboard Core

Workboard Core gives teams a Git-backed way to queue work for AI agents,
hand it to one worker at a time per target, and review the evidence before
calling it done.

It's for teams coordinating work across repositories that want an auditable
handoff between the person requesting work, the agent doing it, and the person
or agent checking it. Core provides the workflow, templates, and command-line
checks. Each team runs its own board and keeps project mappings, queue history,
and credentials private.

**Requirements.** To try it, you need Git, Node.js 22 (the version used in CI),
a shell, and access to GitHub. There's nothing to install in the clone and
no agent or account setup for the smoke test. To run a real board, you'll
also need a private Git repository and a configured agent that can read files,
run commands, and use Git.

## Quick start

In five minutes, check that a clean clone is in sync and see what an empty
queue looks like. This does not dispatch a worker or configure a scheduler.

```sh
git clone https://github.com/2xgrowthagency/workboard-core.git &&
  cd workboard-core
```

From the clone root, run:

```sh
node scripts/check-workboard-git-preflight.mjs --repo "$PWD" &&
  node scripts/check-workboard-queue.mjs --repo "$PWD" --capacity 8 &&
  node scripts/check-workboard-capabilities.mjs --repo "$PWD"
```

Look for `GIT_PREFLIGHT_STATUS=READY` (or `UPDATED` if `main` advanced),
`QUEUE_STATUS=NOTHING_TO_CLAIM`, and `CAPABILITY_MANIFEST_STATUS=VALID`. The queue
should have zero ready tasks and eight available slots. Stop at the first
error.

<a name="first-training-exercise"></a>

To try an actual handoff, follow the [team pilot](docs/team-onboarding.md)
and the [training exercise](docs/workboard-workflow.md#first-training-exercise).
To run your own board, follow the
[private setup guide](docs/new-workboard-initialization.md) to configure
`projects.yaml`, choose one root controller, and prove a no-write dispatch
before enabling recurring polling.

<a name="why-use-it"></a>

## When to use it

Use Workboard when several agents share targets, task state gets lost in
chat, or you need a durable record of who did what and what was verified.
It may be more process than you need for a single agent and a short task.
It is not a hosted agent service or a substitute for access control, reviewer
judgment, or an operator.

## Key docs

- <a name="what-this-is"></a><a name="how-the-roles-fit-together"></a><a name="the-mental-model"></a>[How Workboard works](docs/workboard-workflow.md) covers roles and queue stages.
  <a name="repo-layout"></a>See the [repository layout](docs/workboard-workflow.md#repo-layout) and
  <a name="minimum-rules"></a>[operating rules](docs/workboard-workflow.md#minimum-rules).
- [Write a task](docs/intake-guide.md) using the [packet template](templates/task-packet.md).
  <a name="packet-metadata-and-validation"></a><a name="tool-requirements-in-task-packets"></a><a name="execution-environment-and-state-authority"></a>See the [packet reference](docs/workboard-packet-reference.md) for validation, tool requirements, and execution settings.
- <a name="root-git-preflight"></a><a name="queue-first-check"></a><a name="ambiguous-task-creation"></a>[Operate a board](docs/workboard-operator-reference.md) covers Git preflight, queue checks, and recovery. Use [the root instructions](ORCHESTRATOR.md) and [automation examples](docs/automation-examples.md) to configure your controller.
- <a name="upstreaming-production-derived-upgrades"></a>[Adopt or upgrade](docs/adopter-readiness.md) from a pinned Core release. For production-derived upgrades, see the [upstream synchronization guide](docs/upstream-synchronization.md) and its [validator](scripts/check-upstream-sync.mjs). See the [contribution guide](CONTRIBUTING.md) and [release checklist](RELEASE.md) for upstream work.
- [Known issues and recovery](docs/known-issues-and-recovery.md) covers platform and setup failures. See also the [hosted review gate](docs/github-codex-review-gate.md) and [optional Codex task finalization](docs/codex-task-finalization.md).

<details>
<summary>Operator compatibility notes</summary>

The packet's `execution_environment`, `cloud_environment_name`, and
`task_state_authority` describe where work runs and which system owns state.
High reasoning requires `high_stakes`, `security_sensitive`, `repeatedly_blocked`,
or `unusually_complex`. Luna requires `bounded_high_volume` and
independent verification.

[Desktop task visibility](docs/live-task-visibility.md) requires app-native
proof. Use `portable_only` when native task tools are absent. Do not create a
duplicate after an ambiguous dispatch. Report the raw canonical task ID and a
clickable thread link with that same ID.

Change the root title only after the final outcome is known. Use
`[idle|claimed|qa|review|blocked|done] <useful project or task label>`, not
`[poll]` or generic labels such as `Workboard`, `queue check`, or
`manual Workboard`. These phrases may appear inside larger real names.
Use the [closeout validator](scripts/check-workboard-closeout.mjs) and app-native
readback. If it is unavailable, report the exact timeout, error, or mismatch.

Standalone closeout uses only `CODEX_THREAD_ID`. Reject a missing or malformed
ID or a mismatch. Never list tasks or search history to discover it. A
heartbeat for a persistent root task may retain a useful title only with
readback. That exception does not permit worker heartbeat polling. For optional task hygiene,
parse `codex-task-finalizer/v1` and use raw fields, never encoded wire text, in
app-native calls.

</details>

Maintained by [2x Growth Agency](https://github.com/2xgrowthagency) and released
under the [MIT License](LICENSE).
