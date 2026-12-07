# How Workboard works

The [README](../README.md) smoke test checks an empty board. This guide explains
how a configured board runs real task packets. For the root controller's
standing instructions, see [ORCHESTRATOR.md](../ORCHESTRATOR.md).

## What this is

GitHub issues are the default system of record for scope, ownership, and
status. Small teams can use GitHub issues alone. Workboard's optional packet
lanes track routing, execution, and proof:

0. Open or select a GitHub issue with scope, acceptance criteria, and guardrails.
1. If you use packet lanes, add a task packet to `tasks/ready/` and link the
   issue by its absolute URL.
2. The root orchestrator claims eligible work into `tasks/claimed/`.
3. The orchestrator delegates each packet to a scoped worker in its target
   project.
4. Each worker sends the persistent root task one final callback with immutable
   proof and the exact next lane.
5. Work needing independent verification moves to `tasks/qa/`, where a separate
   QA companion returns `PASS`, `FAIL`, or `BLOCKED`.
6. QA-passed work (or work not requiring QA) moves to `tasks/review/`.
7. A human or context owner reviews the evidence and moves it to `tasks/done/`.

For a new setup, use a configured agent that can read files, run shell
commands, and use Git. The legacy OpenClaw and Hermes onboarding path is
retired. Existing deployments can follow their compatibility procedures. A
live shutdown requires a verified remote backup and separate direct approval
for that instance.

Canonical app-native task routing requires a host with live task creation
and readback. See
[live task visibility](live-task-visibility.md).

[`workboard-capabilities.json`](../workboard-capabilities.json) declares the
protocol version, current Core release, and capability status so adopters can
tell supported features from tracked, unimplemented work. Validate it from the
repo root with `node scripts/check-workboard-capabilities.mjs --repo "$PWD"`.
The `starter_sync` field records the Workboard Core release or commit.
Protocol 1.x retains the field name for downstream compatibility.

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

These are responsibility boundaries, not separate vendors or models. Keep each
role in its own task with only the context and permissions it needs:

- **Assistant / intake:** understands intent and shapes the packet.
- **Root orchestrator:** owns queue state, locking, and routing.
- **Builder worker:** edits one target project and returns proof.
- **QA companion:** verifies fresh evidence independently without editing code
  or trusting the builder's conclusion.
- **Human / context owner:** makes the final review decision.

| Core role | Typical owner | May merge? |
| --- | --- | --- |
| Intake | Assistant that records the request and acceptance criteria | No |
| Root orchestrator | Router that assigns work and reconciles proof | No, routing grants no merge authority |
| Builder | Worker that implements and opens the pull request | No |
| Independent verifier | Non-author reviewer or QA companion | No, signs off on evidence |
| Accountable human | Person who approves the result and sensitive actions | Only when separately authorized as merge owner |
| Repository owner | Maintainer designated to merge approved changes | Yes, after checks, non-author sign-off, and human approval |

## Why use it

Chat threads are a poor source of truth. Workboard gives you:

- visible queue state and a plain Git audit trail;
- clean handoffs between humans and agents;
- parallel workers without colliding on the same target;
- proof checks before calling work "done";
- blockers that survive context resets.

## The mental model

- **Root orchestrator (air traffic control):** inspects the board, claims safe
  independent packets, enforces per-target locks, reconciles completion
  callbacks, records proof, and stops on blockers. Keep the root orchestrator
  out of implementation work.
- **Builder workers (pilots):** each gets one packet, one target path, and clear
  proof requirements.
- **QA companions (inspectors):** run in a separate task (titled
  `[qa][TEAM-123] <short label>` for legacy Linear-backed work) inside the target
  project with the acceptance criteria, pinned commit or artifact, verification
  tools, and a local artifact directory. They return `PASS`, `FAIL`, or
  `BLOCKED` and do not edit the builder's code.

How routing stays safe without polling workers:

- Ordinary polls never read, monitor, or heartbeat active worker threads.
- Claimed and active-QA packets consume capacity and lock only their exact
  decoded `target_project_id` + `target_path` tuple; ready work for other
  targets keeps routing up to capacity.
- Every builder and QA handoff receives the persistent `root_task_id` and
  current `worker_creation_attempt_id` (never a guessed future task ID). Live
  readback writes the canonical `worker_thread_id`, and the worker sends one
  final callback.
- The callback gate requires `worker_creation_status: canonical`,
  `completion_callback_status: pending`, duplicate-key checks, and matching
  canonical task and attempt IDs. Delayed or noncanonical callbacks are treated
  as recovery evidence, and callback failure emits
  `ROOT_RECONCILIATION_REQUIRED` with the same immutable proof and attempt ID.

### Agent messaging rules

Keep routine updates in a task log. Send messages for a requested action, a
question, a blocker, or a decision waiting on a human. Assign one coordinator
per brief and wake at most two peer agents for it. Send the required completion
callback through the existing handoff contract.

### Operator status

Optionally track open asks with a GitHub `waiting` label or a private
`asks/OPEN.md` ledger. Ask the root to read the queue lanes and that ledger and
report, in order, what is waiting on a human (with the decision and owner), what
is in flight, and what has landed. On an issue-only board, read issue state in
place of packet lanes. Use queue summaries for active work.

## Repo layout

```text
docs/
  orchestrator-protocol.md        # standing instructions for the root loop
  dependency-promotion.md         # promotion metadata and bounded root workflow
  task-packet-schema.md           # v2 metadata, transitions, validation, migration
  intake-guide.md                 # how to write packets
  automation-examples.md          # control cycle and worker examples
  new-workboard-initialization.md # repo, controller, automation, and smoke setup
  github-codex-review-gate.md     # exact-head hosted review and rework gate
  live-task-visibility.md         # app-native proof and portable fallback
  codex-task-finalization.md      # optional local Codex task hygiene
  known-issues-and-recovery.md    # operator symptoms, stops, evidence, recovery
  upstream-synchronization.md     # production-derived upgrade and release gate
  pending-improvements.md         # production hardening backlog for Workboard Core
  releases/                       # compatibility, migration, and adoption records
CONTRIBUTING.md                   # contribution workflow and portability boundary
RELEASE.md                        # release checklist
ORCHESTRATOR.md                   # first file for the local root orchestrator
scripts/
  check-workboard-git-preflight.mjs      # root-owned Git status/fetch/ff-only gate
  check-workboard-queue.mjs              # read-only local queue classifier
  classify-codex-task-finalizer.mjs      # read-only task-hygiene candidates
  check-workboard-target-lock.mjs        # exact decoded target-lock check
  check-workboard-callback.mjs           # canonical callback check
  check-task-packet.mjs                  # fail-closed packet schema/lifecycle validator
  check-task-creation-recovery.mjs       # validate recovery state and proof
  check-workboard-closeout.mjs           # validate root state title and task-link proof
  check-workboard-thread-title.mjs       # validate Linear-key-first builder/QA titles
  reconcile-task-creation-recovery.mjs   # write canonical worker and gate callbacks
  check-upstream-sync.mjs                # validate production-derived upgrades
skills/
  workboard-orchestrator/         # optional portable skill instructions
templates/
  task-packet.md                  # copy into tasks/ready/
  task-creation-recovery.md       # reconcile ambiguous app-native creation
  local-operator-setup.md         # private local project and automation handoff
  workboard-initialization-record.md # durable first-smoke and activation proof
  upstream-sync-record.md         # compatibility/migration/adoption record
tasks/
  backlog/                        # valid work not yet eligible to claim
  ready/                          # ready to claim
  claimed/                        # active work
  qa/                             # implementation complete, independent QA pending/active
  blocked/                        # blocked with reason and proof
  review/                         # QA-passed or QA-not-required, final review pending
  done/                           # verified complete
  archive/                        # terminal archived packets with reason and proof
projects.example.yaml             # copy to projects.yaml and customize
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

This tree shows the main files and lifecycle lanes, not an exhaustive listing.
`tasks/backlog/` and `tasks/archive/` do not contain tracked files in a clean
Core clone.

See the [capability manifest guide](capability-manifest.md) for feature status
and [pending improvements](pending-improvements.md) for planned work.

## Minimum rules

- **Privacy and scope:** No secrets or raw private memory dumps in the repo. If
  a project or path is unknown, block and ask—never guess. Done requires proof.
- **Root and capacity:** One root orchestrator loop at a time. Default max
  active (claimed + active-QA) tasks: 8. One worker per packet; workers do not
  spawn workers unless the packet explicitly allows a bounded read-only swarm.
- **Locks and event-driven workers:** Claimed and active-QA packets lock only
  their exact target tuple; unrelated targets continue up to capacity. Active
  workers are event-driven—no periodic history reads, monitoring, or worker
  heartbeat polling.
- **Callbacks:** Each builder or QA task sends one final callback to persistent
  `root_task_id`. Only a callback matching canonical `worker_thread_id` and
  current `worker_creation_attempt_id` can route; noncanonical callbacks are
  recovery evidence, and callback failure emits `ROOT_RECONCILIATION_REQUIRED`.
  Hosts without app-native task APIs set `worker_visibility_status: portable_only`,
  record the stable `worker_portable_session_id`, leave `worker_thread_id` empty,
  and return root reconciliation evidence.
- **Desktop visibility and ambiguous creation:** Desktop delegation requires
  live app-native list/read proof (persisted helper or session metadata is not
  enough). A task-creation timeout or ambiguous result keeps the packet claimed,
  holds its target lock and capacity slot, and forbids duplicate creation until
  recovery resolves it. Move to `tasks/blocked/` and release the lock only after
  recovery proves no usable canonical worker remains and records the next action.
- **Independent QA:** QA runs in a separate task and verifies fresh evidence
  rather than trusting the builder's conclusions.
- **Worker and QA titles:** In legacy Linear mode, implementation titles start with the
  issue key: `[TEAM-123] <short label>`. Dedicated QA uses
  `[qa][TEAM-123] <short label>`. State stays in Linear and packet metadata, not
  in the title prefix. Validate requested titles and exact app-native readback
  with `scripts/check-workboard-thread-title.mjs` before recording a canonical
  thread.
- **Delegation links:** Every verified builder, QA, and canonical recovery
  response reports both the raw canonical task ID and
  `::created-thread{threadId="<RAW_TASK_ID>"}` with that same ID; other link
  directives are unsupported.
- **Codex root closeout titles:** Set the root title only after the final outcome is
  known, using `[idle|claimed|qa|review|blocked|done] <useful project or task label>`,
  and verify via app-native readback. Reject `[poll]` and generic labels
  (`WB`, `Workboard`, `poll`/`polling`, `queue check`, `manual Workboard`, or
  generic-only closeout/check/status labels), while allowing those substrings
  inside larger real names. If a title change is unavailable or unverified,
  report the exact failed call, timeout/error, or mismatch. Portable roots
  record their cycle outcome in the adopter's own status surface.
- **Standalone Codex closeout identity:** Read the current root task UUID only from
  `process.env.CODEX_THREAD_ID`; reject missing, malformed, or mismatched IDs
  and never list tasks or search history to discover it. Only a heartbeat
  delivered to an intentionally persistent root task may retain an unchanged
  useful title (with the exception and exact readback recorded).

## First training exercise

Use a configured training board and a no-write target. Finish
[team onboarding](team-onboarding.md) and the
[manual dispatch canary](new-workboard-initialization.md#phase-4-required-initial-smoke-test)
before running this loop, and keep recurring schedules paused.

1. Add a harmless packet to `tasks/ready/` (for example, "inspect this repo and
   suggest one README improvement").
2. Have the root orchestrator claim it.
3. Have the root start one worker in the registered no-write target.
4. Have the worker return proof so the root moves the packet to `tasks/qa/`.
5. Run a separate product-read-only QA task and record `PASS`, `FAIL`, or
   `BLOCKED`.
6. If the packet links a PR or issue and publication is authorized, post the
   concise QA result and record the comment URL; otherwise follow the
   worker-notification fallback.
7. Move a `PASS` to `tasks/review/`, inspect the evidence, and move it to
   `tasks/done/`.

That dry run exercises the full loop without risking a real project.
