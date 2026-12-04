# Initialize a New Workboard

Use this guide as the first instruction for an agent or operator creating a
Workboard from Core. It covers repository ownership, root-controller
setup, local operator setup, automation boundaries, and the required first-task
smoke test.

Start with the Quickstart for issue-only work in GitHub. The packet canaries
in this guide apply when the adopter enables Workboard packet lanes.

Before setup, assign two deployment roles:

- **Root controller** owns queue synchronization, claims, routing, callbacks,
  and state transitions.
- **Local operator** configures local paths, the chosen agent's task surface,
  and any host-specific automation.

Record the real controller and operator names in the private adopter repository.
The Core contract stays role-based so a new adopter cannot inherit another
person's identity or machine bindings by accident.

## Recommended Repository Shape

Create a new private repository from Core. Do not fork by default.

A Workboard contains organization-specific project mappings, packet history,
and operating state. An independent repository gives that state its own access
policy and lifecycle. Fork ancestry is not required by the protocol, capability
manifest, or synchronization validator.

Keep Core as a read-only remote or source coordinate so upgrades remain
auditable:

```bash
git clone https://github.com/2xgrowthagency/workboard-core.git <ADOPTER_WORKBOARD_DIRECTORY>
cd <ADOPTER_WORKBOARD_DIRECTORY>
git remote rename origin core
git remote add origin <PRIVATE_ADOPTER_WORKBOARD_REPOSITORY_URL>
git push -u origin main
```

A fork is reasonable only when all Workboard state may inherit Core's
visibility and the organization explicitly wants GitHub's fork-based update
workflow. Copying files without retaining a Core commit or release coordinate
is not recommended because future upgrades become difficult to reconcile.

## One Root Controller

Choose exactly one active root controller. The root controller owns Git
synchronization, queue classification, claims, routing, callbacks, and Workboard
state transitions.

- The designated root controller owns manual runs, event wakes, and any
  fallback sweep.
- The local operator's Codex polling automation is a paused manual fallback unless root
  ownership is explicitly handed over.
- A Codex-only thread-hygiene automation may remain active because it does not
  read or mutate Workboard queue packets.
- Before switching root control, pause the current poller, verify the paused
  state, disable the old event bindings if present, record the handoff, and
  only then enable the replacement.

Never run two controllers or a controller and local Codex automation as
concurrent Workboard roots.
Per-target locks prevent duplicate workers, but they do not make concurrent root
writers safe.

## Phase 1: Initialize the Private Board

1. Record the exact Core commit or release used for initialization.
2. Copy `projects.example.yaml` to `projects.yaml`.
3. Replace every example project with the real project ID, repository, local
   path, default branch, and worker surface.
4. Create the queue directories if the checkout does not already contain them:

   ```bash
   mkdir -p tasks/{ready,claimed,qa,blocked,review,done}
   ```

5. Reconcile `workboard-capabilities.json` with the new board. A copied file is
   not proof that a customized board supports a capability.
6. Validate the initialized checkout:

   ```bash
   node scripts/check-workboard-capabilities.mjs --repo "$PWD"
   node --test tests/*.test.mjs
   git diff --check
   ```

7. Commit and push the private board before configuring any poller.

Read these files in order when adapting behavior:

1. `ORCHESTRATOR.md`
2. `docs/new-workboard-initialization.md`
3. `docs/orchestrator-protocol.md`
4. `skills/workboard-orchestrator/SKILL.md`
5. `docs/automation-examples.md`
6. `docs/known-issues-and-recovery.md`
7. `docs/capability-manifest.md`

## Phase 2: Configure the Root Controller

The root controller must receive the private Workboard path, the private repository remote,
and the instruction to treat `ORCHESTRATOR.md` as its standing root contract.

Start with a manual cycle using the generic root prompt in
`docs/automation-examples.md`. A host with no installed skill can follow the
expanded instructions from its shell. The cycle must:

- run from the Workboard checkout;
- perform Git preflight before reading queue details;
- run the queue classifier before packet or project reads;
- use one external run-memory file per configured fallback poll, outside the
  repository;
- stop on idle, claimed-only, synchronization, authentication, or judgment
  outcomes exactly as the protocol requires;
- create at most one worker for one creation-attempt ID;
- verify the worker through the same native OpenClaw task surface when one is
  available;
- require a one-shot completion callback for a canonical worker and retain
  portable completion as reconciliation evidence when using a portable worker;
- commit and push every Workboard transition; and
- apply the existing idle-pause rules to any fallback poll and verify the
  paused state on the host.

If OpenClaw does not expose a native task create/list/read surface, use the
portable worker contract. Record the portable session identity and do not claim
app-native visibility or canonical task readback.

Keep automatic wakes disabled until the initial smoke test passes. For
[event-first wakes](automation-examples.md#event-first-wakes), wire your GitHub
events to this root and keep at most one low-frequency fallback sweep. The
fallback uses the existing idle-pause rules. If events are unavailable, use
only the fallback schedule.

## Phase 3: Prepare the Local Operator

The local operator should receive a private, board-specific operator file created from
`templates/local-operator-setup.md`. The root controller may generate that file
in the private Workboard repository after the operator supplies the checkout
paths and any host-specific bindings.

The local operator's setup must include:

1. A local clone of the private Workboard.
2. An agent that can run shell commands and Git in that checkout.
3. A local clone at a verified absolute path for each target repository.
4. GitHub CLI access for issues and pull requests. Run `gh auth status` and
   verify access to the private repositories.
5. A manual trigger for the same root cycle, with ownership and any enabled
   event or fallback bindings recorded in the private setup file.

### Codex Desktop only

Authenticate on the intended host. Create a saved Codex project for the
Workboard checkout and each target used for app-native dispatch. Verify exact
project-path readback before delegating. Record any Codex automation's name,
ID, schedule, state-file location, status, and owner. A separately scoped
Codex thread-hygiene automation may remain active when it never reads or
writes Workboard packet state.

The local operator file belongs in the private Workboard, not public Core. Do
not put private paths, automation IDs, credentials, or project names in
Core-derived public adoption records.

## Phase 4: Required Initial Smoke Test

The first packet on every new Workboard must be a harmless dispatch smoke test.
Do not add production work first.

Create it by copying `templates/task-packet.md` into `tasks/ready/` with a valid
packet ID such as `YYYYMMDD-001-initial-dispatch-smoke-test`. Fill every required
packet-schema field and use a disposable or no-write target project.

The worker handoff must contain this exact bounded instruction:

> This is a harmless Workboard dispatch smoke test. Do not modify files,
> repositories, automations, external services, or settings. Reply exactly
> `SMOKE_TEST_OK`, return the required completion evidence to the root through
> the selected handoff, and stop.

The packet acceptance criteria are below. A Codex root verifies its title
through the app-native tools. A portable root uses a state-first heading in
its outcome report.

1. The packet validates with `scripts/check-task-packet.mjs`.
2. A manual root cycle or a manual trigger of the real polling automation sees
   `READY_WORK_AVAILABLE`.
3. The root claims and pushes the packet before creating a worker.
4. Exactly one worker is created in the configured target project or portable
   session.
5. Native create/list/read proof records the same attempt ID, task ID, target,
   cwd, title, and handoff, or the packet truthfully records `portable_only`.
6. The worker returns exactly `SMOKE_TEST_OK` with packet, attempt, and
   immutable target identity. A canonical worker also sends one completion
   callback with its matching task ID.
7. On the canonical path, the root reconciles the callback and moves the packet to `tasks/review/`.
   On the portable path, the root records session, checkout, handoff, and
   completion proof as reconciliation evidence. Retain the packet and its
   lock until there is a verified reconciliation path.
8. With valid transition evidence, the local operator or designated reviewer
   verifies the smoke result, records the review transition, and only then moves the packet to `tasks/done/`.
9. A second poll while the task is claimed creates no duplicate worker.
10. The completed root uses a useful state-first title; each Linear-backed
   implementation worker uses `[TEAM-123] <short label>` and QA uses
   `[qa][TEAM-123] <short label>`. Every task exposes the canonical task link or
   portable session proof.
11. Git history contains the claim, review, and done transitions on the private
    remote.

Record the result in a private copy of
`templates/workboard-initialization-record.md`.

If any criterion fails, keep recurring polling disabled. Preserve the packet,
attempt ID, any returned task ID, exact error, and partial readback. Follow
`docs/known-issues-and-recovery.md`; never retry an ambiguous create call by
creating another worker.

## Phase 5: Verify the Scheduled Path

After the initial manual smoke passes:

1. Enable only the chosen automatic wake path for the designated root.
2. Add one second harmless packet for the automated wake smoke test.
3. Let the chosen GitHub event or fallback schedule wake the root and discover
   the packet. Verify preflight and queue classification.
4. Apply the same no-write instruction and acceptance criteria.
5. Verify that the local operator's fallback queue poll remains paused.
6. Record the trigger and run identity, worker evidence, callback or
   reconciliation evidence, final packet path, and no-duplicate proof.

Only leave an automated path active after both canaries pass for that path.
If the adopter also enables a fallback sweep, prove it separately with the same
single-root and idle-pause controls.

## Initialization Is Complete When

- the private repository is clean and synchronized;
- capability validation and the full test suite pass;
- `projects.yaml` contains only real, verified routing targets;
- the designated controller is the only active root controller;
- the local operator has a private setup guide, and any alternate poller is
  paused;
- the first packet completed the initial dispatch smoke test;
- the enabled automatic wake path completed its own smoke test. If used, the
  scheduled polling path completed its own smoke test;
- duplicate prevention and callback reconciliation were observed; and
- the initialization record is committed without credentials or private
  runtime output.
