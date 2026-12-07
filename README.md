# Workboard Core

A Git-backed task queue for coordinating AI agents across repositories: one
worker per target at a time, with proof checked before work is done.

**Who it's for.** Teams running multiple agents across shared repositories that
want visible queue state, clean handoffs between requester, builder, and
independent QA, and a Git audit trail. Core supplies the workflow docs,
templates, and CLI checks; each team runs its own private board with its own
project map, task history, and credentials.

**Requirements.** Smoke test: Git, Node.js 22 (tested in CI), a shell, and
GitHub access—no packages to install and no agent or account setup. Real board:
a private Git repo and a configured agent that can read files, run shell
commands, and use Git.

## Quick start

Check Git sync, an empty queue, and the capability manifest on a clean clone.
The Git preflight fetches `origin/main` and may fast-forward your local `main`
branch when it is clean and behind; these commands do not dispatch a worker or
start a scheduler.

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

Expect `GIT_PREFLIGHT_STATUS=READY` (or `UPDATED` if local `main` fast-forwarded),
`QUEUE_STATUS=NOTHING_TO_CLAIM` (`READY=0`, `AVAILABLE_CAPACITY=8`), and
`CAPABILITY_MANIFEST_STATUS=VALID`. Stop at the first error.

<a name="first-training-exercise"></a>

Next: set up a private board with the [Quickstart](docs/QUICKSTART.md), or try a
safe handoff with [team onboarding](docs/team-onboarding.md) and the
[training exercise](docs/workboard-workflow.md#first-training-exercise). The
[initialization guide](docs/new-workboard-initialization.md) covers
`projects.yaml`, one root controller, and a no-write check before enabling
polling.

<a name="why-use-it"></a>

## Good at / Not good at

**Good at**
- Parallel agents across shared repos without collisions on the same target.
- Keeping queue state, blockers, and verification proof in Git instead of chat.
- Separating implementation from independent, read-only QA and human review.

**Not good at**
- Quick single-agent tasks—the packet and lane flow is extra overhead.
- Hosting or running agents—this is a protocol and CLI suite, not a service.
- Replacing access control, reviewer judgment, or an accountable operator.

## Key docs

- <a name="what-this-is"></a><a name="how-the-roles-fit-together"></a><a name="the-mental-model"></a>[How Workboard works](docs/workboard-workflow.md) — roles, lifecycle lanes,
  <a name="repo-layout"></a>[repository layout](docs/workboard-workflow.md#repo-layout), and
  <a name="minimum-rules"></a>[operating rules](docs/workboard-workflow.md#minimum-rules).
- [Write a task](docs/intake-guide.md) with the [packet template](templates/task-packet.md).
  <a name="packet-metadata-and-validation"></a><a name="tool-requirements-in-task-packets"></a><a name="execution-environment-and-state-authority"></a>See the [packet reference](docs/workboard-packet-reference.md) for validation, tool flags, and execution settings.
- <a name="root-git-preflight"></a><a name="queue-first-check"></a><a name="ambiguous-task-creation"></a>[Operate a board](docs/workboard-operator-reference.md) — Git preflight, queue checks, and recovery. Configure your controller with [ORCHESTRATOR.md](ORCHESTRATOR.md) and [automation examples](docs/automation-examples.md).
- <a name="upstreaming-production-derived-upgrades"></a>[Adopt or upgrade](docs/adopter-readiness.md) from a pinned Core release. For production-derived upgrades, see [upstream synchronization](docs/upstream-synchronization.md) and its [validator](scripts/check-upstream-sync.mjs). See [CONTRIBUTING.md](CONTRIBUTING.md) and [RELEASE.md](RELEASE.md) for upstream work.
- [Known issues and recovery](docs/known-issues-and-recovery.md) — platform and setup failures, plus the [hosted review gate](docs/github-codex-review-gate.md) and [optional Codex task finalization](docs/codex-task-finalization.md).

<details>
<summary>Operator compatibility notes</summary>

Packets declare `execution_environment`, `cloud_environment_name`, and
`task_state_authority`. Use the configured model and reasoning. High reasoning
requires `high_stakes`, `security_sensitive`, `repeatedly_blocked`, or
`unusually_complex`. Where the route requires the eligibility gate, validate
exact `bounded_high_volume` and independent verification.

[Desktop task visibility](docs/live-task-visibility.md) requires app-native
proof; use `portable_only` when native task tools are absent. Never create a
duplicate after an ambiguous dispatch. Report both the raw canonical task ID and
a clickable thread link with that same ID.

On the Codex path, verify the saved project and use app-native title tools.
Portable roots record the cycle outcome in the adopter's status surface.
Change the Codex root title only after the final outcome is known, using
`[idle|claimed|qa|review|blocked|done] <useful project or task label>`—not
`[poll]` or generic labels like `Workboard`, `queue check`, or
`manual Workboard` (those phrases are allowed inside larger real names). Verify
with the [closeout validator](scripts/check-workboard-closeout.mjs) and
app-native readback; if unavailable, report the exact timeout, error, or
mismatch.

Standalone Codex closeout uses only `CODEX_THREAD_ID`, rejecting a missing, malformed,
or mismatched ID—never list tasks or search history to discover it. A heartbeat
for a persistent root task may retain a useful title only with readback; that
exception does not allow worker heartbeat polling. For optional task hygiene,
parse `codex-task-finalizer/v1` and pass raw fields, never encoded wire text, to
app-native calls.

</details>

Maintained by [2x Growth Agency](https://github.com/2xgrowthagency). Released
under the [MIT License](LICENSE).
