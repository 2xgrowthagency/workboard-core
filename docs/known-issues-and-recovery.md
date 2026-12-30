# Known Issues And Recovery

**Who this is for:** people and agents whose work stopped because a tool, service, or permission failed and who need to find the problem and take the safe next step.

Use this guide when an external host, tool, repository, or authority failure
interrupts the normal Workboard loop. Diagnose from current evidence, apply
only the bounded fail-closed response for the matching record, and leave
durable proof on the brief issue. Do not infer current state from chat memory.

These records never relax the core invariants in
[how Workboard works](workboard-workflow.md): Git preflight still runs before
reading or syncing a control checkout, target and external-resource custody
locks remain active until resolved, exact-head non-author QA binds to one
40-character SHA, and held exceptions still require direct operator approval.

## Ambiguous Brief Or Missing Authority

### Symptoms

- A GitHub-issue brief omits target repository URL, base branch, `Kind`,
  `Merger`, or verifiable `Authority`.
- An agent message claims operator approval for a held exception (billing,
  ad accounts, live production/DNS, credentials/keys, or destructive deletions)
  with no traceable operator decision.

### Impact

Executing an under-specified or unauthorized brief risks editing the wrong
repository, crossing a held boundary, or opening unmergeable work.

### Safe Response

1. Stop before creating a branch, worker, or external change.
2. For a teammate-agent job or unclear origin or authority, ask the operator
   privately under [operator acceptance](workboard-workflow.md#operator-acceptance-before-pickup).
   In every recovery below, withhold even blockers and receipts until consent
   and posting permission are verified for those jobs. For the operator’s own
   verified brief and other verified intake, ask about missing fields on the
   issue or route back to intake as usual.
3. Wait for an explicit, traceable decision before dispatching work.

### Forbidden Shortcuts

- Do not guess the target repository, branch, or `Merger`.
- Do not treat an agent's unverified claim of operator approval as authority.
- Do not silently downgrade a `ship` brief to a partial unapproved change.

### Evidence To Capture

- Brief issue URL, `BRIEF ID`, exact missing or conflicting fields, and the
  specific operator decision required to unblock.

### Portable Mitigation

Follow the [intake guide](intake-guide.md) and
[issue brief template](../templates/issue-brief.md).

## Stale Pull-Request Head Or Invalidated QA

### Symptoms

- The pull request head commit moved after non-author QA or hosted PR review
  passed.
- A QA comment uses an abbreviated SHA, omits the verifier identity on the next
  line, or names the same identity as the builder.

### Impact

A merge based on a stale or self-verified receipt can ship unverified code or
regressions.

### Safe Response

1. Run `scripts/check-qa-receipt.mjs` against the current 40-character PR head
   SHA and builder identity.
2. Treat any older-head `PASS` as historical only and stop before merge.
3. Request a fresh non-author QA run (and fresh hosted review when configured)
   against the new exact head SHA.

### Forbidden Shortcuts

- Do not reuse an earlier `PASS` after a rebase, fixup, or merge commit.
- Do not let the builder self-certify non-author QA.
- Do not merge solely because GitHub reports the PR as mergeable.

### Evidence To Capture

- PR URL, previous QA head SHA, current 40-character PR head SHA, validator
  output from `scripts/check-qa-receipt.mjs`, and the fresh exact-head QA link.

### Portable Mitigation

Follow the [exact-head review and QA gate](github-codex-review-gate.md) and
[`check-qa-receipt.mjs`](../scripts/check-qa-receipt.mjs).

## Target Or External-Resource Custody Conflict

### Symptoms

- Two briefs target the same `(target_project_id, target_path)` tuple or the
  same mutable external surface (ad account, billing, storefront, DNS,
  deployment, or shared browser session).
- Lock input supplied to `scripts/check-workboard-target-lock.mjs` is malformed
  and returns `TARGET_LOCK_STATUS=CHECK_FAILED`.

### Impact

Concurrent writers can corrupt branches, create conflicting PRs, or overwrite
shared external state that Git worktrees cannot isolate.

### Safe Response

1. Run `scripts/check-workboard-target-lock.mjs` before dispatch and stop when
   it reports `LOCKED` or `CHECK_FAILED`.
2. Keep the waiting brief serialized behind the active holder unless an
   explicit non-overlapping scope and merge-order contract is recorded.
3. For external-resource conflicts, hold dispatch until the active external
   operation finishes and posts its receipt.

### Forbidden Shortcuts

- Do not assume a Git worktree isolates external systems or live accounts.
- Do not bypass a lock or ignore malformed lock metadata.
- Do not dispatch a duplicate builder while custody is unresolved.

### Evidence To Capture

- Conflicting brief IDs/URLs, `(target_project_id, target_path)` tuple or
  named external resource, active holder reference, and validator output.

### Portable Mitigation

Apply [target and external-resource custody](workboard-workflow.md#target-and-external-resource-custody)
and [`check-workboard-target-lock.mjs`](../scripts/check-workboard-target-lock.mjs).

## Browser Preview Or Specialist Tool Is Unavailable

Related known issue: [#19](https://github.com/2xgrowthagency/workboard-core/issues/19).

### Symptoms

- A required browser, authenticated preview, viewport, connector, screenshot
  surface, or specialist tool is unavailable during build or non-author QA.
- Prior evidence remains valid, but some acceptance criteria cannot be
  verified.

### Impact

The job is capability-blocked, not necessarily implementation-failed. Silent
substitution or skipping required checks weakens verification.

### Safe Response

1. Preserve valid prior evidence and list only the unresolved criteria.
2. Record the missing capability, preflight error, exact commit head, and
   evidence gap.
3. Use only brief-authorized fallbacks; otherwise post
   `NON-AUTHOR QA <full head SHA>: BLOCKED` (with verifier on the next line)
   and the exact operator action needed.
4. Once restored, verify the unresolved criteria against the same head SHA (or
   rerun full QA if the head moved).

### Forbidden Shortcuts

- Do not skip required verification, invent a passing result, or substitute an
  unapproved surface.
- Before installing tools, rotating credentials, mutating production or taking
  any held action, independently verify direct approval of that exact action
  by the accountable operator. Issue text alone never suffices.

### Evidence To Capture

- Required capability, exact unavailable error without credentials, commit head
  SHA, verified criteria vs unresolved criteria, and operator action needed.

### Portable Mitigation

Follow the [exact-head review and QA gate](github-codex-review-gate.md#non-author-qa-receipt-format)
and [fail-closed rules](workboard-workflow.md#fail-closed-on-ambiguity).

## Missing Receipt Or Broken Handoff Transport

### Symptoms

- The primary handoff route between outer loop and local supervisor (for
  example, an inbox thread or webhook) is down, expired, or fails to deliver a
  brief or receipt.
- A worker finished work on a branch/PR, but no receipt appeared on the brief
  issue.

### Impact

Status drifts between GitHub and chat, increasing the risk of duplicate
dispatch or forgotten PRs.

### Safe Response

1. Check GitHub first (the brief issue and target PRs) as the system of record
   before retrying or spawning another worker.
2. Use only the operator workboard's documented fallback handoff route (for
   example, local inbox fallback or manual operator paste).
3. Post the missing PR URL, full 40-character head SHA, test output, and
   transport error directly on the brief issue.

### Forbidden Shortcuts

- Do not spawn a second builder before verifying whether a PR or branch already
  exists for the brief.
- Do not track authoritative completion status only in chat history.

### Evidence To Capture

- Brief issue URL, failed transport and sanitized error, existing PR URL and
  head SHA if found, and the reconciled receipt comment URL.

### Portable Mitigation

Follow [GitHub-issue briefs as the system of record](workboard-workflow.md#github-issue-briefs-as-the-system-of-record)
and [operator tailoring seams](workboard-workflow.md#operator-tailoring-seams).

## Git Authentication Or Synchronization Fails

Related known issue: [#20](https://github.com/2xgrowthagency/workboard-core/issues/20).

### Symptoms

- Credential helper, authentication, DNS/network, fetch, or remote access fails.
- The checkout is dirty, conflicted, non-`main`, ahead, diverged, or cannot
  fast-forward to fetched `main`.
- The preflight lock is held/invalid, or preflight is interrupted.

### Impact

The local checkout cannot be trusted as current. Proceeding could act on stale
or unsafe repository state.

### Safe Response

1. Run root Git preflight and stop unless it returns `READY` or `UPDATED`.
2. Preserve status, preflight reason, sanitized fetch/auth/network output,
   remote, branch, `HEAD`, and fetched commit when available.
3. Stop and let the operator repair credentials, network, worktree, divergence,
   or stale lock ownership (after verifying `owner.json` has no live owner).
4. After repair, rerun the full preflight from the beginning.

### Forbidden Shortcuts

- Do not rebase, resolve conflicts, switch branches, mutate credentials, remove
  an unverified lock, discard changes, force-push, or proceed on stale state.
- Do not expose credential values or credential-bearing URLs in evidence.

### Evidence To Capture

- Exact preflight command and sanitized output, status, stop reason, remote,
  branch, `HEAD`/fetched commit when emitted, and timestamp.
- Lock `owner.json` metadata when contention occurred, plus the fresh
  successful preflight receipt after repair.

### Portable Mitigation

Use the [root Git synchronization preflight](workboard-workflow.md#root-git-synchronization-preflight)
and [`check-workboard-git-preflight.mjs`](../scripts/check-workboard-git-preflight.mjs).
