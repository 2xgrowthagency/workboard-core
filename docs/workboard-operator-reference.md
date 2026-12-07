# Workboard operator reference

Run these commands from the Workboard repository root. See the
[orchestrator protocol](orchestrator-protocol.md) for the full contract, and
complete the [initialization guide](new-workboard-initialization.md) before
enabling a poller on a new private board.

## Root Git preflight

Before classifying the queue, run the dependency-free Git sync gate:

```bash
node scripts/check-workboard-git-preflight.mjs --repo "$PWD"
```

What it checks:
- Canonicalizes `--repo` and requires an exact match to Git's top-level
  directory (symlinks and `..` are allowed only when they resolve to that root;
  nested subdirectories fail closed).
- Inspects branch and working-tree status, fetches `origin/main` (override the
  remote with `--remote <name>`; the target branch is always `main`), and
  fast-forwards only when `main` is clean and strictly behind.
- Revalidates branch, conflict state, exact `HEAD` and `FETCH_HEAD`, and
  tracked/untracked status before fast-forwarding and again before reporting
  success. Any concurrent change fails closed.
- Continue only on `GIT_PREFLIGHT_STATUS=READY` or
  `GIT_PREFLIGHT_STATUS=UPDATED`. Dirty, conflicted, non-main, ahead, diverged,
  fetch/auth/network, or failed fast-forward states return
  `GIT_PREFLIGHT_STATUS=STOP` without reading the queue.

**Cooperative lock and signals.** The gate takes an atomic directory lock at
`<git-common-dir>/workboard-root-preflight.lock/` before inspecting Git state
and removes its own lock right after emitting `READY`, `UPDATED`, or `STOP`.
Competing compliant roots stop. Locks never auto-expire; use the
[lock recovery procedure](orchestrator-protocol.md#cooperative-lock-and-recovery)
for stale locks. Because this is cooperative exclusion rather than checkout
compare-and-swap, keep one root writer per checkout. On `SIGHUP`, `SIGINT`, or
`SIGTERM`, the gate terminates the active Git process group, emits
`STOP REASON=INTERRUPTED` with the signal, removes its owned lock, and exits
nonzero.

## Queue-first check

Before loading `projects.yaml`, packet bodies, or task history, run the
read-only queue classifier:

```bash
node scripts/check-workboard-queue.mjs --repo "$PWD" --capacity 8
```

It never invokes Git, moves packets, or writes inside the repository. It
verifies `--repo` is a canonical root containing `.git`, then prints queue
counts, claimed and active-QA target locks, completed QA results, available
capacity (default `8`), and one routing status. At capacity it reports
`WORK_IN_PROGRESS` even when ready tasks are waiting.

Scheduled polls can track idle streaks in a strict one-line state file outside
the repo:

```bash
node scripts/check-workboard-queue.mjs \
  --repo "$PWD" \
  --run-memory "$HOME/.local/state/workboard/poll.json" \
  --idle-pause-threshold 4 \
  --idle-pause-action recommend
```

Create the parent directory during automation setup; the classifier atomically
writes only the state file. Stable `NOTHING_TO_CLAIM` and claimed-only
`WORK_IN_PROGRESS` runs increment `NO_ACTION_STREAK`; any queue change or
actionable lane resets it. At the threshold, `recommend` suggests pausing and
`pause` emits `IDLE_PAUSE_REQUESTED=1` for the host scheduler to act on and
verify (ready or pending-QA work never triggers a pause). The file stores only
version, outcome, hashed queue signature, streak, and timestamp; malformed,
multiline, oversized, symlinked, or in-repo files fail closed.

### Event-first wakes

After a manual smoke test, an adopter can wire GitHub events to wake the same
root for an issue labeled `ready`, a pull request opened or merged, or CI
failing on `main`. Core provides the control cycle. The adopter owns event
delivery and can keep one low-frequency fallback sweep for changes it cannot
observe. Serialize all entry points under the same root and retain the
idle-pause rules for the fallback poll.

**Optional Codex task hygiene.** Once an outcome is known, Codex operators can
run the read-only finalizer in
[codex-task-finalization.md](codex-task-finalization.md). It reads only
explicitly named local rollout files and exact configured automation ID/name
pairs, emits canonical `codex-task-finalizer/v1` JSONL candidates, and leaves
all mutations and readback to app-native tools (no session-root scans, SQLite
reads, or hard deletes). Always parse raw JSONL fields; never pass encoded wire
text as an app-native title.

**Core test suite:**

```bash
node --test tests/*.test.mjs
```

**Target-lock check** (when ready work and active locks coexist):

```bash
node scripts/check-workboard-target-lock.mjs \
  --target-project-id "$TARGET_PROJECT_ID" \
  --target-path "$TARGET_PATH" \
  --claimed-locks "$CLAIMED_LOCKS" \
  --qa-active-locks "$QA_ACTIVE_LOCKS"
```

## Ambiguous task creation

An app-native task-creation timeout may have persisted the task. Never retry
blindly:

1. Keep the packet in `tasks/claimed/` with its target lock active.
2. Copy `templates/task-creation-recovery.md` and use live app-native list/read
   to find the original task.
3. Authorize a replacement only when live evidence proves the original is absent
   or unusable, select one canonical task, and archive or stand down only proven
   duplicates (preserving history).
4. Validate the filled recovery packet:

```bash
node scripts/check-task-creation-recovery.mjs <RECOVERY_PACKET>
```

Recovery distinguishes a verified `canonical_worker` from a proven
`no_usable_worker`; only `no_usable_worker` allows moving the packet to
`tasks/blocked/` and releasing the lock without canonicalization. After recovery
completes, rerun dependency promotion and queue classification before resuming
routing (see [orchestrator-protocol.md](orchestrator-protocol.md)).

For platform or environment failures beyond creation ambiguity, see
[known issues and recovery](known-issues-and-recovery.md).

**Dependency promotion** uses the bundled read-only scanner (root owns the
resulting lane move; see [dependency promotion](dependency-promotion.md)):

```bash
node scripts/check-workboard-promotions.mjs --repo <WORKBOARD_PATH>
```

## Upstreaming production-derived upgrades

Generalize operational improvements without copying host-specific state. Update
the protocol, portable skill, task packet template, automation examples, focused
tests, and one compatibility/migration record together. The record links adopter
uptake back to the public Core issue or release (no fork or remote naming
convention required).

Follow [upstream synchronization](upstream-synchronization.md), then validate
your diff against an explicit local base ref:

```bash
node scripts/check-upstream-sync.mjs \
  --repo <WORKBOARD_CORE_ROOT> \
  --base <LOCAL_BASE_REF> \
  --record docs/releases/<UPGRADE_RECORD>.md
```

The validator rejects incomplete syncs, missing compatibility/migration impact
or adoption backlinks, and host-specific paths, identifiers, private identities,
credentials, or local persistence assumptions. See
[CONTRIBUTING.md](../CONTRIBUTING.md) and [RELEASE.md](../RELEASE.md) for the
contributor and release checklists.

The ST-013 gate also requires an updated, valid capability manifest. Use
[capability-manifest.md](capability-manifest.md) to reconcile status, set the
portable Core release or commit coordinate, refresh evidence digests, and review
the manifest diff before running the gate.
