# Workboard operator reference

Run the commands below from the Workboard repository root. The
[orchestrator protocol](orchestrator-protocol.md) defines the full operating
contract. For a new private board, follow the
[initialization guide](new-workboard-initialization.md) before enabling a poller.

## Root Git preflight

Before queue classification, run the dependency-free root synchronization gate:

```bash
node scripts/check-workboard-git-preflight.mjs --repo "$PWD"
```

The requested path is canonicalized first and must exactly equal Git's canonical
top-level directory. Symlink and `..` aliases are accepted only when they resolve
to that same root; nested repository directories are rejected explicitly. It
then inspects branch and status, fetches `origin/main`, and fast-forwards only when
the checkout is clean `main` and strictly behind. Continue only for
`GIT_PREFLIGHT_STATUS=READY` or `GIT_PREFLIGHT_STATUS=UPDATED`. Dirty,
conflicted, non-main, ahead, diverged, fetch/auth/network, and failed
fast-forward states return `GIT_PREFLIGHT_STATUS=STOP` without queue reads.
Use `--remote <name>` when the intended remote is not `origin`; the intended
branch remains `main`. Before a fast-forward and again before reporting success,
the gate revalidates the branch, conflict state, exact `HEAD` and `FETCH_HEAD`,
and full tracked/untracked status. A concurrent change fails closed.

The gate coordinates root processes with an atomic directory at
`<git-common-dir>/workboard-root-preflight.lock/`. It acquires the lock after
repository discovery but before branch, status, or fetch inspection, holds it
through synchronous `READY`, `UPDATED`, or `STOP` emission, and removes its own
lock immediately afterward. A competing compliant root stops. Existing locks,
regardless of age, are never auto-expired or auto-removed; follow the explicit
[lock recovery procedure](orchestrator-protocol.md#cooperative-lock-and-recovery).

This is cooperative exclusion, not compare-and-swap over the Git checkout. It
cannot stop an uncooperative external process from changing refs or files after
the final observation. Keep one root writer per Workboard checkout.

Git commands run as interruptible child process groups. `SIGHUP`, `SIGINT`, or
`SIGTERM` latches an interruption, terminates the active Git group, suppresses
`READY`/`UPDATED`, emits `STOP REASON=INTERRUPTED` with the signal, cleans the
owned lock, and exits nonzero.

## Queue-first check

Before loading project registries, packet bodies, or task history, run the
dependency-free classifier:

```bash
node scripts/check-workboard-queue.mjs --repo "$PWD" --capacity 8
```

It does not invoke Git, move packets, create directories, or write inside the
Workboard repository. It reports local queue counts, claimed and active-QA
target locks, completed QA results, configured/available capacity, and one
routing status. Capacity defaults to 8; at capacity it reports
`WORK_IN_PROGRESS` even when ready work is waiting. As an independent path
identity guard, it canonicalizes `--repo` and requires a real root `.git` file or
directory; this rejects nested paths while keeping Git synchronization and
judgment exclusively in the preflight.

Scheduled polls can opt into a strict one-line state file outside the repo:

```bash
node scripts/check-workboard-queue.mjs \
  --repo "$PWD" \
  --run-memory "$HOME/.local/state/workboard/poll.json" \
  --idle-pause-threshold 4 \
  --idle-pause-action recommend
```

Create the external parent directory during automation setup; the classifier
creates and atomically replaces only the state file.

Stable `NOTHING_TO_CLAIM` and claimed-only `WORK_IN_PROGRESS` snapshots increment
`NO_ACTION_STREAK`. A changed queue signature or any actionable lane resets it.
At the threshold, `recommend` emits a recommendation; `pause` emits
`IDLE_PAUSE_REQUESTED=1` for the host automation controller to execute and verify.
Ready or pending-QA inventory never requests a pause. The memory file contains
only version, outcome, hashed queue signature, streak, and timestamp; malformed,
multiline, oversized, symlinked, or in-repo memory fails closed.

After an outcome is known, Codex operators may run the optional read-only task
finalizer described in the [task finalization guide](codex-task-finalization.md).
It accepts only explicitly named local rollout files and exact configured
automation ID/name pairs, emits bounded state-first candidates, and leaves every mutation
and readback to app-native task tools. It does not scan private session roots,
read a Codex database, or hard-delete task rows.
Its output is canonical `codex-task-finalizer/v1` JSONL: strict parsing yields
raw task IDs/titles/actions, and encoded or serialized wire text must never be
used as an app-native title.

When validating a Core checkout, run the tests with:

```bash
node --test tests/*.test.mjs
```

When ready work and active locks coexist, check each candidate with:

```bash
node scripts/check-workboard-target-lock.mjs \
  --target-project-id "$TARGET_PROJECT_ID" \
  --target-path "$TARGET_PATH" \
  --claimed-locks "$CLAIMED_LOCKS" \
  --qa-active-locks "$QA_ACTIVE_LOCKS"
```

## Ambiguous task creation

An app-native task-creation timeout may happen after persistence. Do not retry it
as if it were a confirmed failure. Keep the packet claim and target lock, copy
`templates/task-creation-recovery.md`, and use live app-native list/read to find
the original, authorize a replacement only when the original is proven absent or
unusable, and select one canonical task. Archive or stand down only proven
duplicates; preserve their history.

Validate a filled recovery packet with:

```bash
node scripts/check-task-creation-recovery.mjs <RECOVERY_PACKET>
```

Recovery completion records and reruns both dependency promotion and queue
classification before routing resumes. See the
[orchestrator protocol](orchestrator-protocol.md) for the full checklist.
Recovery records distinguish a verified
`canonical_worker` from a conclusively proven `no_usable_worker`; only the
latter permits a blocked transition and lock release without canonicalization.

For external platform and environment failures beyond creation ambiguity, use
[known issues and recovery](known-issues-and-recovery.md). Each record maps symptoms and impact to a
bounded safe response, forbidden shortcuts, evidence, and the existing portable
mitigation contract.

Dependency promotion uses the bundled read-only frontmatter scanner:

```bash
node scripts/check-workboard-promotions.mjs --repo <WORKBOARD_PATH>
```

Root owns the resulting queue transition. See [dependency promotion](dependency-promotion.md) for
portable packet metadata, policy semantics, output encoding, and bounded review.

## Upstreaming Production-Derived Upgrades

Operational improvements must be generalized without copying host-specific
state. Update the protocol, portable skill, task packet template, automation
examples, focused tests, and one compatibility/migration record together. The
record links each customized Workboard's adoption back to the originating public
Core issue or release; no fork relationship or remote naming convention is
required.

Follow [`docs/upstream-synchronization.md`](upstream-synchronization.md),
then validate the actual change set against an explicit local base ref:

```bash
node scripts/check-upstream-sync.mjs \
  --repo <WORKBOARD_CORE_ROOT> \
  --base <LOCAL_BASE_REF> \
  --record docs/releases/<UPGRADE_RECORD>.md
```

The check rejects incomplete synchronization, missing compatibility or migration
impact, absent adoption backlinks, and newly introduced host-specific paths,
identifiers, private identity values, credentials, or local persistence
assumptions. See [`CONTRIBUTING.md`](../CONTRIBUTING.md) and
[`RELEASE.md`](../RELEASE.md) for the contributor and release checklists.

The ST-013 gate also requires a changed, valid capability manifest. Follow
[`docs/capability-manifest.md`](capability-manifest.md) to reconcile clone
status, set the portable Core release or commit coordinate, refresh evidence
digests, and inspect the manifest diff before running the upstream gate.
