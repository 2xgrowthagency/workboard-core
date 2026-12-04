# Team Onboarding and Training

Use this guide for a facilitated Workboard pilot. It gives every participant a
safe hands-on path without confusing a training clone with a production
adopter or enabling an unverified scheduler.

Use GitHub issues as the default system of record for scope, ownership, and
status. Packet lanes can track execution and proof for an issue. Linear is
retired as a default state authority. Its legacy adapter is for adopters that
explicitly configure and certify it.

## Choose the lane first

- **Training sandbox:** use a clean clone of Workboard Core, a disposable
  no-write target, and manual cycles only. This is the correct lane for a
  participant who does not yet have a named adopter repository.
- **Adopter setup:** use the participant's assigned private Workboard repository
  and its profile. Do not clone Workboard Core over an adopter or copy another person's
  `projects.yaml`, paths, saved-project IDs, automation IDs, or schedule.

Keep every recurring scheduler paused during training. Leave an adopter's
automatic wake path enabled only after both canaries for that path pass and
the initialization record is committed.

## Prerequisites

Each participant must prove, without sharing secrets:

1. Git and Node.js are available.
2. The GitHub CLI (`gh`) is authenticated for issue and pull-request work.
   Run `gh auth status` and verify access to the assigned repositories.
3. Your agent can run shell commands and Git in the Workboard checkout.
4. Each target repository is cloned at a known absolute path.
5. `projects.yaml` maps only verified project IDs and paths.

Record the operating system, checkout paths, controller, and any trigger and
fallback owners in a private copy of `templates/local-operator-setup.md`.
Never put credentials or private runtime output in Git.

### Codex Desktop only

For app-native dispatch, authenticate on the intended machine and save projects
for the Workboard and each target. Verify the exact project-to-path mappings
and record the saved-project names and IDs in the private setup record. Check
these bindings before creating workers.

## Validate the checkout

From the Workboard root:

```bash
node scripts/check-workboard-git-preflight.mjs --repo "$PWD"
node scripts/check-workboard-capabilities.mjs --repo "$PWD"
node scripts/check-workboard-queue.mjs --repo "$PWD" --capacity 1
node --test tests/*.test.mjs
git diff --check
```

Stop on a dirty/diverged checkout, failed authentication, unknown path,
capability mismatch, or unexpected queue state. For the Codex Desktop path,
also stop when a required saved project is missing.

## Run a manual control cycle

On a host with skill support, install or verify the adopter's pinned, hash-checked copies of
`workboard-control-cycle` and the adopter profile. In the permanent Workboard
root task, run only:

```text
Use $workboard-control-cycle to run one fail-closed Workboard control cycle through the installed adopter profile.
```

The prompt contains no cadence, paths, identity bindings, model routing, or
platform-specific rules. Those belong in the adopter profile and machine-local
automation record.

On another host, follow the [portable root instructions](../ORCHESTRATOR.md)
and run the preflight and classifier from the Workboard checkout. Use the
[portable worker evidence](live-task-visibility.md#portable-fallback) when
app-native task APIs are unavailable.

## Manual dispatch canary

For issue-only training, use the Quickstart's no-write issue and record the
single worker dispatch, its result, and the review in that GitHub issue.
When using packet lanes, use the no-write packet in
`docs/new-workboard-initialization.md`. Prove:

1. Exactly one root owns the cycle.
2. Git preflight and queue classification pass.
3. The packet is claimed and pushed before worker creation.
4. Exactly one correctly rooted worker is created. Record live readback for
   app-native dispatch or session, path, and handoff evidence for portable mode.
5. A second cycle does not create a duplicate.
6. With a canonical task, verify that the callback reaches review with
   immutable identity and proof. With a portable session, return the result
   and attempt proof to the root as reconciliation evidence. Record the
   unsupported canonical callback path and retain the packet's state and lock
   until the adopter has a verified reconciliation path.
7. A human verifies the evidence before a packet reaches done.

If any step fails or worker creation is ambiguous, keep scheduling disabled and
record the exact blocker. Do not retry by creating a second worker.

## Scheduled-path canary

After the manual canary passes, test the chosen wake path. For issue-only work,
use a second no-write issue and verify a single dispatch before leaving the
binding enabled. For packet-based work:

1. Bind the adopter's chosen [event wake](automation-examples.md#event-first-wakes)
   or fallback schedule to the one root cycle.
2. Keep alternative wakes paused while testing.
3. Trigger the chosen path with one harmless no-write packet.
4. Verify the binding, actual run, worker evidence, callback or reconciliation
   evidence, final lane, and no-duplicate behavior.
5. Record the evidence in a private copy of
   `templates/workboard-initialization-record.md`.

Leave recurring polling enabled only when the adopter's activation contract
allows it. A code-complete adopter may still be operationally `NOT_INSTALLED`.

## Two-hour facilitator agenda

- **0-15 minutes:** issue ownership and status in GitHub, optional Workboard
  packet execution and proof, and the worker handoff.
- **15-30 minutes:** demonstrate one known-good manual cycle and its proof.
- **30-55 minutes:** machine prerequisites, authentication, repositories,
  runtime-specific bindings, and exact checkout verification.
- **55-80 minutes:** configure either the training sandbox or assigned adopter;
  keep all schedules paused.
- **80-100 minutes:** each participant runs the manual dispatch canary.
- **100-110 minutes:** inspect or create the one-line schedule and explain the
  activation gate; run a scheduled-path canary only on a ready adopter.
- **110-120 minutes:** questions, blockers, and exit checks.

## Exit criteria

Each participant can find the GitHub issue, identify its owner and current
status, and link the review or execution proof. When using packet lanes, they
can also locate the linked packet and determine its execution state.

Each participant can explain the state model, identify the root controller,
locate the assigned Workboard and target, and run the validation commands.
Packet users can invoke the manual cycle and show the worker's callback or
reconciliation evidence. Record unresolved setup gaps in GitHub issues and
show whether the adopter's automatic wake path is active or paused.
