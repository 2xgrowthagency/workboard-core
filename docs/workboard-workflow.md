# How Workboard works

The [README](../README.md) smoke test checks an empty board. This overview
explains what happens once a configured board has real packets. For the
root controller’s standing instructions, start with [ORCHESTRATOR.md](../ORCHESTRATOR.md).

## What this is

Workboard is a shared filesystem/Git protocol:

1. Write a task packet in `tasks/ready/`.
2. A root orchestrator claims eligible work into `tasks/claimed/`.
3. The orchestrator delegates each packet to a correctly-scoped worker thread/project.
4. Each worker sends the persistent root task one final callback with immutable proof and the exact next lane.
5. Work that requires independent verification moves to `tasks/qa/` and a separate QA companion returns `PASS`, `FAIL`, or `BLOCKED`.
6. QA-passed work, or work that does not require QA, moves to `tasks/review/`.
7. A human or context owner checks the verified outcome and moves it to `tasks/done/`.

The filesystem and Git workflow does not require OpenClaw. Agents such as
Codex Desktop, Codex CLI, Claude Desktop, Claude Code, and OpenClaw can use
the portable protocol when configured to read files, run commands, and use
Git. Canonical app-native task routing depends on the host providing live task
creation and readback. See [live task visibility](live-task-visibility.md).

The protocol version and portable capability inventory are declared in
[`workboard-capabilities.json`](../workboard-capabilities.json). Validate it from the repository root with
`node scripts/check-workboard-capabilities.mjs --repo "$PWD"`. It records the
current Core release, reusable capabilities, and implementation status so an
adopter can distinguish supported behavior from tracked but unimplemented work.
The manifest field remains named `starter_sync` in protocol 1.x for downstream
compatibility, and it records the Workboard Core source coordinate.

## How the roles fit together

```mermaid
flowchart LR
    H["Human<br/>request or decision"]

    subgraph CP["Control plane"]
        A["Assistant or intake agent<br/>context and task shaping"]
        O["Workboard root<br/>orchestrator and state manager"]
        R["Human or context-owner review<br/>business judgment"]
    end

    subgraph EP["Execution plane"]
        W["Builder worker<br/>one task and one target"]
        Q["QA companion<br/>independent product-read-only verification"]
    end

    H --> A
    A -->|"scope and create packet"| O
    O -->|"claim and delegate"| W
    W -->|"one final callback and immutable proof"| O
    O -->|"QA required"| Q
    O -->|"QA not required"| R
    Q -->|"one final PASS callback"| R
    Q -->|"one final FAIL callback: rework"| O
    Q -->|"one final BLOCKED callback"| A
    R -->|"approved"| X["Done"]
    R -->|"changes needed"| O
```

These are responsibility boundaries, not necessarily different vendors or models. Keep each role in a separate task with the minimum context and permissions it needs:

- the assistant understands intent and business context;
- the root orchestrator owns queue state and routing;
- the builder changes one target project;
- the QA companion verifies fresh evidence without fixing or trusting the builder's conclusion;
- the human or context owner makes the final judgment.

## Why use it

Chat threads are bad source-of-truth. Workboard gives you:

- visible queue state;
- safe handoffs between humans and agents;
- parallel workers without losing the plot;
- per-target duplicate prevention without blocking unrelated work;
- proof requirements before “done”;
- blockers that survive context resets;
- a simple Git audit trail.

## The mental model

The root orchestrator is air traffic control. It should:

- inspect the board;
- claim only safe, independent tasks;
- route each task to the right worker/project;
- treat active work as per-target locks;
- reconcile one-shot completion callbacks;
- record proof;
- stop at blockers.

Workers are pilots. Each worker gets one packet, one target path, and clear proof requirements.

Ordinary polls never inspect, monitor, heartbeat, or babysit active task history.
Claimed and active-QA packets consume capacity and lock their exact decoded
`target_project_id` + `target_path` tuple. Ready work for other targets keeps
routing up to capacity. Every builder and QA create handoff receives the persistent source
`root_task_id` and current `worker_creation_attempt_id`, but no future task ID.
Complete live readback writes canonical `worker_thread_id`; the task then sends exactly one final callback. Only a
callback matching the packet's current task and attempt can route; delayed or
noncanonical callbacks are recovery evidence. The callback gate also requires
source `worker_creation_status: canonical` and `completion_callback_status: pending` after structural duplicate-key
rejection. Callback failure emits
`ROOT_RECONCILIATION_REQUIRED` with the same immutable proof and attempt ID.

QA companions are inspectors. Linear-backed QA runs use separate `[qa][TEAM-123] <short label>` tasks inside the existing target project. They get the acceptance criteria, a pinned commit or immutable artifact, the required verification tools, and a local artifact directory. They report `PASS`, `FAIL`, or `BLOCKED`; they do not quietly fix the builder's work.

Do not turn the root orchestrator into a roaming implementation agent. That is how boards become soup.

## Repo layout

```text
docs/
  orchestrator-protocol.md  # standing instructions for the root loop
  dependency-promotion.md   # promotion metadata and bounded root workflow
  task-packet-schema.md     # v2 metadata, transitions, validation, migration
  intake-guide.md           # how to write packets
  automation-examples.md    # Codex/Claude/OpenClaw patterns
  new-workboard-initialization.md # repo, controller, automation, and smoke setup
  github-codex-review-gate.md # exact-head hosted review and rework gate
  live-task-visibility.md   # app-native proof and portable fallback
  codex-task-finalization.md # optional local Codex task hygiene
  known-issues-and-recovery.md # operator symptoms, stops, evidence, recovery
  upstream-synchronization.md # production-derived upgrade and release gate
  pending-improvements.md   # production hardening backlog for Workboard Core
  releases/                 # compatibility, migration, and adoption records
CONTRIBUTING.md              # contribution workflow and portability boundary
RELEASE.md                   # release checklist
ORCHESTRATOR.md              # first file for the local root orchestrator
scripts/
  check-workboard-git-preflight.mjs # root-owned Git status/fetch/ff-only gate
  check-workboard-queue.mjs # read-only local queue classifier
  classify-codex-task-finalizer.mjs # read-only task-hygiene candidates
  check-workboard-target-lock.mjs # exact decoded target-lock check
  check-workboard-callback.mjs # canonical callback status/identity/role/lane check
  check-task-packet.mjs # fail-closed packet schema and lifecycle validator
  check-task-creation-recovery.mjs # validate recovery state and proof
  check-workboard-closeout.mjs # validate root state title and task-link proof
  check-workboard-thread-title.mjs # validate Linear-key-first builder and QA titles
  reconcile-task-creation-recovery.mjs # write canonical worker and gate callbacks
  check-upstream-sync.mjs # validate synchronized production-derived upgrades
skills/
  workboard-orchestrator/    # optional portable skill instructions
templates/
  task-packet.md            # copy this into tasks/ready/
  task-creation-recovery.md # reconcile ambiguous app-native creation
  local-operator-setup.md   # private local project and automation handoff
  workboard-initialization-record.md # durable first-smoke and activation proof
  upstream-sync-record.md # compatibility/migration/adoption record
tasks/
  backlog/                  # valid work not yet eligible to claim
  ready/                    # ready to claim
  claimed/                  # active work
  qa/                       # implementation-complete, independent QA pending/active
  blocked/                  # blocked with reason/proof
  review/                   # QA-passed or QA-not-required, final review pending
  done/                     # verified complete
  archive/                  # terminal archived packets with reason/proof
projects.example.yaml       # copy to projects.yaml and customize
tests/
  check-workboard-callback.test.mjs
  check-task-packet.test.mjs
  check-workboard-queue.test.mjs
  check-workboard-target-lock.test.mjs
  codex-task-finalizer.test.mjs
  live-task-visibility-docs.test.mjs
  task-creation-recovery.test.mjs
  workboard-closeout.test.mjs
```

This tree shows the principal files and lifecycle lanes, not an exhaustive
listing. `tasks/backlog/` and `tasks/archive/` are lifecycle lanes that do not
contain tracked files in a clean Core clone.

See the [capability manifest guide](capability-manifest.md) for feature status
and the [pending improvements](pending-improvements.md) for planned work.

## Minimum rules

- No secrets in this repo.
- No raw private memory dumps.
- One root orchestrator loop at a time.
- Default max active claimed or active-QA tasks: 8.
- One worker per packet.
- Claimed and active-QA packets lock only their exact target tuple; unrelated targets continue up to capacity.
- Active workers are event-driven: no periodic history reads, monitoring, or heartbeats.
- Each builder/QA task sends exactly one final callback to persistent `root_task_id`. Only callback `worker_task_id` matching canonical `worker_thread_id` and matching `worker_creation_attempt_id` can route; noncanonical callbacks are recovery evidence. Callback failure emits `ROOT_RECONCILIATION_REQUIRED`.
- A task-creation timeout is ambiguous; no replacement is allowed without live app-native absence or unusability proof.
- QA runs in a separate task and does not inherit the builder's conclusions as truth.
- Every Linear-backed implementation title starts with its immutable issue key: `[TEAM-123] <short label>`. Dedicated QA is the only role prefix: `[qa][TEAM-123] <short label>`. State belongs in Linear and packet metadata, so it never replaces the issue key in an issue-bound title.
- Validate each requested title and exact app-native readback with `scripts/check-workboard-thread-title.mjs` before recording a builder or QA thread as canonical.
- Root closeout titles are applied only after the final outcome is known, use `[idle|claimed|qa|review|blocked|done] <useful project or task label>`, and are app-native read back before success is claimed. Final `[poll]` titles are invalid. Token/phrase-aware validation rejects leading `WB`, `Workboard`, `poll`/`polling`, `queue check`, and `manual Workboard`, plus generic-only closeout/check/status labels, while permitting those character sequences inside larger real names. Unavailable or unverified title changes report the exact failed call, timeout/error, or requested-versus-observed mismatch.
- Every verified builder, QA, and canonical task-creation recovery response reports both the raw canonical task ID and exactly the clickable `::created-thread{threadId="<RAW_TASK_ID>"}` directive with that same ID; other directive/link forms are unsupported.
- Standalone closeout obtains its current root task UUID only from `process.env.CODEX_THREAD_ID`, rejects missing/malformed/mismatched identity, and never uses task list/search or history discovery. Persistent-root heartbeats are exempt.
- Only a heartbeat delivered to an intentionally persistent root task may retain an unchanged useful state-first title, with the exception and exact readback recorded; worker heartbeat polling remains forbidden.
- Workers do not spawn workers unless a packet explicitly allows a bounded read-only swarm.
- Unknown project/path means block and ask, not guess.
- Done requires proof.
- Desktop delegation requires live app-native list/read proof; persisted helper or session metadata alone is not visibility proof.
- An ambiguous app-native result keeps the source packet claimed, its exact target lock/capacity active, and duplicate routing forbidden until recovery resolves it.
- A packet moves to blocked and releases its lock only after recovery proves no usable/canonical worker remains and records the exact next action.
- Callbacks route only for the source packet's current canonical worker task ID and creation attempt ID. Hosts without app-native task APIs use the honest `portable_only` fallback, keep `worker_thread_id` empty, and return root reconciliation evidence instead of claiming canonical callback routing.

## First training exercise

Use a configured training board and a no-write target. Follow the
[team onboarding guide](team-onboarding.md) and the
[manual dispatch canary](new-workboard-initialization.md#phase-4-required-initial-smoke-test)
before trying the QA handoff below. Leave recurring schedules paused.

1. Add one harmless task packet, such as “inspect this repo and suggest one README improvement.”
2. Have the root orchestrator claim it.
3. Have the root start one worker in the registered no-write target project and path.
4. Have the worker return proof and let the root route the packet to `tasks/qa/`.
5. Start a separate product-read-only QA task and record a `PASS`, `FAIL`, or `BLOCKED` result.
6. If the packet links a PR or issue and publication is authorized, publish the concise QA result there and record the comment URL. Otherwise follow the worker-notification fallback.
7. Route a pass to `tasks/review/`, inspect the result, and move it to `tasks/done/`.

That dry run teaches the whole loop without risking a real project.
