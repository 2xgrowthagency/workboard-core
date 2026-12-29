# Optional board-local Core update proposals

This guide is for a board owner reviewing an **inactive** portable template.
Nothing here enrolls a board, promotes a release, installs a workflow, starts a
scheduler, merges a PR or enables dispatch. The stable-v2 index is initially
empty. Until maintainers separately promote a tested build containing these
files, enrollment cannot use this implementation as released tooling.

## Authority and trust

Use the [stable-v2 reader](stable-v2-channel.md) already trusted by the board.
Keep board policy, accepted pin and runtime evidence private. Core never needs
a board directory, organization credential or access to another repository.
Use a repository-scoped token with only contents and pull-request access;
never use a company-wide credential. Grant no permission, administration,
workflow-dispatch, deployment, issue-edit or merge authority to the updater.

The portable adapter is `scripts/workboard-update.mjs`. Enrollment installs a
separately reviewed copy of its dependency closure under
`.workboard-update/trusted/scripts/`. This copy is **not Core-managed**, and is
never refreshed by an update proposal. Its dependencies are:

- `workboard-update.mjs`, `workboard-channel.mjs`, `workboard-adopter.mjs`;
- `check-workboard-capabilities.mjs`, `check-upstream-sync.mjs`;
- `check-qa-receipt.mjs`, `check-owner-acceptance.mjs`.

All seven files must come from the same immutable, verified promoted payload.
Record that full source commit and the seven file hashes in the enrollment
review. Follow any further static imports if a later reviewed release changes
this closure. Do not bootstrap by executing a downloaded candidate or using a
floating branch, version label, PR artifact or unverified archive. A trusted
bootstrap upgrade is a separate board-owned review, never automatic adoption.

## Enrollment is a separate reviewed board change

1. Choose notes-only indefinitely, or explicitly opt into compatible proposals.
   Establish a clean v2 baseline first. V1 boards use the non-writing historical
   migration report and a separate reviewed migration; never loosen the v2
   parser, delete private history or adopt the excluded legacy shims.
2. With the trusted reader and complete canonical Core object cache, verify the
   promoted baseline, actual board inventory bytes/modes and release manifest.
   Review the exact entry and its publication snapshot. Save the reader's pin
   format as `.workboard-update/pin.json`, tracked mode `100644`. Never infer a
   pin from ST/version labels or create one for an unpromoted build.
3. Review a private copy of `templates/workboard-update-policy.json` at
   `.workboard-update/policy.json`. Replace the board coordinate and base.
   Default remains `off`, paused, without opt-in. Set mode `notes` or
   `proposals`, cadence `manual` or `weekly`, and `opt_in: true` only by explicit
   board-owner approval. Proposal mode additionally requires an accountable
   human `owner` login (verified from the trusted board base, never from the
   proposal or organization name), `shared_owner_login` (defaults `true`,
   fail-closed), a board brief URL, named merger and nonempty exact GitHub
   Actions check names. Add protected
   board-local files or directory prefixes to `protected_paths`.
4. Record private runtime evidence at `.workboard-update/readiness.json` using
   the strict adopter-readiness format. Bind `core_commit` to the accepted pin.
   Require consistent identity, single-writer authority and disabled scheduler.
   Incomplete prerequisites may remain `PARTIAL_NOT_ACTIVE`; conflicting,
   enabled or unknown runtime custody blocks proposals. Updating a pin does not
   reattest runtime evidence: refresh that protected evidence by separate review
   before the next proposal. Even `CURRENT` authorizes no activation.
5. Copy the reviewed trusted dependency closure described above. Keep its path,
   the policy, readiness evidence and workflow protected from the managed
   inventory. Root `AGENTS.md`, `STRATEGY.md`, `projects.yaml`, `.env*` and
   `.github/` are never updateable. A new release claiming a protected path
   blocks the entire proposal, even if that path's contents did not change.
6. Review `templates/workboard-update-workflow.yaml` before installing it under
   the board's `.github/workflows/`. Replace its deliberately invalid container
   image placeholder with a reviewed immutable Node 22 image digest. Verify the
   pinned checkout action, board branch protections, required checks and token
   settings. In **Settings → Actions → General → Workflow permissions**, verify
   **Allow GitHub Actions to create and approve pull requests**. If disabled,
   stop enrollment for an explicit owner decision; the updater never changes
   that setting. PR creation otherwise returns 403 and conservative unknown-write
   handling can retain custody and the intent branch, requiring reconciliation.
   Record the exact target and external-resource custody in the board brief. Use
   one workflow concurrency group and the same custody ref for every updater on
   this board; serialize other same-target writers too.
7. Rehearse on a disposable board first: notes, isolated compatible proposal,
   repeat, decline, unknown result, stale base/head, withdrawal and rollback.
   Never assume a `GITHUB_TOKEN`-created PR has running CI. GitHub's current
   [trigger rules](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)
   put workflows triggered by its `pull_request` opened/synchronize/reopened
   events into an approval-required state. A reviewer with repository write
   access selects **Approve workflows to run** on the PR. Other PR activity types
   do not create runs. If no suitable run is queued, the named merger must use a
   separately authorized board CI workflow with `workflow_dispatch`: in Actions,
   select **Run workflow**, select the exact proposal branch, then verify the
   resulting run's full head SHA and required check names. Review that manual CI
   entry point before enrollment; never substitute a base-branch run or status
   assertion. This updater neither approves nor dispatches CI, and never merges.
   Missing, pending or entirely skipped CI remains blocked. Do not widen updater
   authority to solve setup problems. See GitHub's
   [repository settings guide](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository).

A short board-owned `AGENTS.md` pointer may tell future agents where this guide
and private policy live. It does not wake an agent, inherit Agent OS/Core
instructions, or authorize a schedule. The reviewed weekly workflow does that
only after explicit opt-in. This Core change edits no private instructions.

## Run and validation boundary

The workflow runs only on the board's default branch, manually or once weekly.
The policy can restrict it to manual runs. Off, paused and non-opted-in modes
return `INACTIVE` without resolving the channel or using write authority. Notes
mode reads public summaries/migration links only, produces no patch, and needs
no accepted pin or write token. It is not proof that payloads are adoptable.

For a separately enrolled board, the trusted CLI is:

```sh
node .workboard-update/trusted/scripts/workboard-update.mjs prepare \
  --repo <CLEAN_BOARD_ROOT> --core <COMPLETE_CANONICAL_CORE_CACHE> \
  --trigger manual --out <NEW_DISPOSABLE_CANDIDATE_DIRECTORY>
```

The candidate directory's parent must already exist. The adapter resolves that
parent before creating anything and rejects destinations within either source
repository, including symlink aliases.

Production commands always use `trustedSnapshot`; there is no snapshot override.
The caller refreshes the cache only from canonical Core. The small index is
checked before candidate construction. No-change results build nothing. A pin,
local drift, withdrawal, breaking/intervening migration, tampered payload,
unsafe runtime or unknown format blocks without a candidate patch.

`prepare` applies the reader's patch with `git apply` in a new disposable
clone, adds the new pin, verifies every released file's bytes and modes and
rejects changes outside the exact allowlist. The resulting tree includes the
managed files, release manifest and pin atomically. Private files are unchanged.
The original board remains clean. The disposable candidate has its own complete
Git object store, not an alternate pointing back into privileged files.

Run candidate code only in the workflow's networkless, read-only container with
no credentials, host services, Docker socket, write token or host-writable
mounts. Only disposable `/tmp` is writable. The candidate can run capability
checks and the board's full test suite, not a privileged publisher. Add required
board-specific checks inside that same isolation during enrollment. Failed
checks produce no publication handoff. The validation result binds base,
publication snapshot, proposal key and exact tree; it is not a patch or authority.

A separate job checks out the trusted board base again. It never executes
candidate code or consumes candidate artifacts as scripts, paths or patches.
The trusted writer independently resolves the channel, reconstructs the entire
candidate tree and compares it with the isolated validation result. It checks
the live board base and proposal history before writes and rechecks the channel
before creating a branch and a PR. Any changed snapshot or base requires a new
validation, even if apparently compatible.

## Custody, deduplication and unknown results

The adapter acquires a create-only `workboard-update/custody` ref whose unique
commit records the owner. There is no expiry or automatic lock stealing.
One compliant writer owns it across the whole board mutation. The workflow's
concurrency group is additional serialization, not a substitute for custody.
Other writers must honor the board's target and external-resource locks.

The proposal key hashes board identity, target immutable commit and an explicit
reviewed reauthorization attempt. The deterministic branch is
`workboard-update/proposal-<key>`. The adapter observes all pages of board PR and
branch history and checks again under custody:

- Any open update proposal means `WAIT_OPEN`, including reviewer edits or a
  different target. Never force-push, overwrite edits or open a second update PR.
- A closed unmerged proposal for that key is `DECLINED`; a previously merged
  proposal is `ALREADY_PROPOSED`. Both suppress repeats, including after rollback.
- A matching branch without a PR is `UNKNOWN_RESULT`. Never resend a write just
  because its response was lost. Preserve proposal branches and PR history;
  deleting or renaming them destroys custody evidence and requires a manual
  history audit before resuming.
- A transport error during branch/PR creation retains the owned custody lock.
  A later run reports an existing open PR or unknown branch, or stops at that
  lock. A successful proposal has immediate exact base/head/branch readback.
- To reconsider a declined/rolled-back release, the owner must explicitly review
  a `reauthorizations` entry `{ "commit": "<full target SHA>", "attempt": 1 }`
  in private policy. Increase the attempt for each separate authorization. This
  creates a new key; it never overrides an open proposal or custody conflict.

On an unknown result, the accountable owner first reads the remote ref, PR,
base and head, saves custody evidence and determines exactly which write was
accepted. Reconcile accepted results; never replay an uncertain POST. Remove
only a proven stale owned custody ref through separately authorized board
recovery, after checking no writer remains. Do not erase a proposal branch to
make an automatic retry eligible. If an intent branch exists but no PR was
created, any later PR creation is a separately reviewed recovery, not this
updater retrying. The adapter cannot delete proposal branches, edit PRs or merge.

## Merge handoff, owner acceptance and adoption readback

The private PR includes prior/new pins, migration impact, changed paths,
required permissions, isolated checks, board brief, accountable owner, named
merger, owner acceptance format and rollback. A check result asserted by a
candidate or publisher is not hosted CI, independent QA or owner acceptance.

Every board update proposal and rollback PR requires an authenticated, explicit
human decision from the accountable `owner` recorded in the trusted board base
policy (never inferred from the proposal text or organization name). On the PR,
the owner posts a **new, unedited issue comment** (never edit an existing
comment and do not use a PR review to accept):

```text
OWNER ACCEPT <full 40-char lowercase head SHA>: ACCEPT
Board: <owner/repo>
Base: <full 40-char lowercase base SHA>
PR: #<PR number>
Release: <full 40-char lowercase release commit SHA>
Owner: <accountable owner GitHub login>
```

Edited owner comments are blocked as unprovable regardless of decision or head,
because anyone with repository write access (including a pull-request-write
token) can edit an existing comment on GitHub. To fix an edited or malformed
acceptance comment, delete it and post a new unedited comment. Pull request
reviews can block but never accept, because GitHub's review API does not report
whether an app posted a review; if an owner accidentally pastes a valid
acceptance into an approving review, posting a valid unedited comment still
satisfies the gate, while a malformed `OWNER ACCEPT` receipt in a review blocks
as uncertain until that text is edited out of the review.

To withdraw consent lastingly, submit a `CHANGES_REQUESTED` review (or close
the PR if the owner's own login opened it, since GitHub does not let a PR
author request changes on their own PR). A `CHANGES_REQUESTED` owner review on
any head blocks the PR permanently, even if someone later marks it `DISMISSED`.
A `REVOKE` or `DECLINE` comment also blocks while present, but anyone with
write access or a pull-request-write token can delete it on GitHub, after which
an earlier acceptance comment would count again without `ready` noticing. To
reconsider a blocked or closed release, close the PR and add a reviewed
`reauthorizations` entry in `.workboard-update/policy.json` so a fresh proposal
can be opened. Any new commit, base change, channel withdrawal or revocation
invalidates prior acceptance.

A posting token alone cannot prove human intent: comments from bots, missing
user types or GitHub Apps are rejected, and whenever `shared_owner_login` is
`true` (the default) or the PR author or QA actor shares the owner's login, the
gate requires a separate out-of-band confirmation file (`--confirmation <FILE>`).
The owner or named merger fills in this local JSON file with all nine fields:

```json
{
  "schema_version": 1,
  "confirmed": true,
  "board": "BOARD-OWNER/BOARD-REPOSITORY",
  "base": "<full 40-char lowercase base SHA>",
  "pr": 1,
  "release": "<full 40-char lowercase release commit SHA>",
  "head": "<full 40-char lowercase PR head SHA>",
  "owner": "<accountable owner GitHub login>",
  "channel": "<plain note of how the owner confirmed directly>"
}
```

Core treats that file as **recorded, not authenticated** (any agent on a shared
login could write a local file), so the `READY_FOR_NAMED_MERGER` result sets
`separate_confirmation_authenticated: false` and
`merger_action: "confirm_directly_with_owner_before_merge"`. The named merger
must confirm directly with the owner before merging. Stop on unprovable consent
and report the gap to maintainers rather than guessing.

Manual boards need no installed automation or Core checkout: check the PR by
eye on GitHub to confirm an unedited issue comment from the accountable human
owner (not an app or bot) with `OWNER ACCEPT <full 40-char head SHA>: ACCEPT`
and exact matching `Board`, `Base`, `PR`, `Release` and `Owner` lines, no
`REVOKE`/`DECLINE` comment or `CHANGES_REQUESTED`/`DISMISSED` owner review,
and direct confirmation with the owner whenever logins are shared.

When a Core checkout (or `.workboard-update/trusted/scripts/` on an enrolled
board) is available, you can also check a single receipt with
`check-owner-acceptance.mjs` after first confirming on GitHub that no later
`REVOKE`/`DECLINE` comment or blocking owner review exists:

```sh
node scripts/check-owner-acceptance.mjs \
  --receipt-file <RECEIPT_FILE> \
  --board <OWNER/REPO> \
  --base <FULL_40_CHAR_BASE_SHA> \
  --pr <PR_NUMBER> \
  --release <FULL_40_CHAR_RELEASE_SHA> \
  --expected-head <FULL_40_CHAR_HEAD_SHA> \
  --owner <OWNER_LOGIN> \
  --actor <COMMENT_AUTHOR_LOGIN> \
  --actor-type User \
  --via-app false \
  --edited false \
  --shared-login true \
  --confirmation-file <SEPARATE_CONFIRMATION_JSON>
```

Pass `--shared-login false` (omitting `--confirmation-file`) only when the
owner's login is exclusive and never shared with any agent. The protocol
requires an explicit decision before merge, but cannot prevent an administrator
from bypassing unenforced repository rules. Owner acceptance never replaces real
CI, exact-head non-author QA, custody or named-merger checks, and never
activates dispatch.

Before the named merger acts, run the trusted read-only readiness command with
a read-only board token and the current canonical Core cache. Supply the token
through the approved process environment as `WORKBOARD_UPDATE_TOKEN`, never in
command arguments or logs. `publish` reads the same variable with the separately
reviewed board-local contents and pull-request write scope:

```sh
node .workboard-update/trusted/scripts/workboard-update.mjs ready \
  --repo <CLEAN_BOARD_BASE_ROOT> --core <COMPLETE_CANONICAL_CORE_CACHE> \
  --pr <PR_NUMBER> [--confirmation <SEPARATE_CONFIRMATION_JSON>]
```

It reconstructs the expected tree without running candidate code, verifies PR
scope, exact parent/tree/head, freshly read board base and current release,
actual successful GitHub Actions results for every required check, one
current-head `NON-AUTHOR QA <full head SHA>: PASS` comment with verifier on the
next line, and authenticated current-head owner acceptance (plus separate
confirmation when a shared login cannot prove intent). The verifier must match
the authenticated comment author and differ from the PR author. Absent,
pending, unreadable, failed, cancelled, duplicate or skipped checks block.
Missing, forged, bot-posted, stale, revoked, uncertain or unconfirmed owner
acceptance blocks even when CI and QA pass. Reviewer edits, new commits, stale
base or a withdrawn release require renewed validation, fresh exact-head
non-author QA and fresh owner acceptance; no old receipt carries automatically.
The named merger still verifies their own board authority and held exceptions
immediately before merging. The adapter never merges, grants permission, marks
a PR ready or authorizes activation.

After an authorized merge, the named merger reads the actual default-branch
pin, managed bytes and modes back before recording adoption success on the
board brief. A PR existing, a merge response or matching release label is not
success. Leave incomplete readback unresolved; never record success or dispatch.

## Reviewed rollback

1. Pause proposals by reviewed private policy. Keep the affected release
   suppressed through the durable proposal/decline history. Preserve the latest
   observed channel history; a rollback must not hide a withdrawal.
2. Review a revert of the update commit, restoring **both** managed files and
   `.workboard-update/pin.json` in one board PR. Do not automatically downgrade,
   rewrite history, copy private state into Core or reset updater history.
3. Check the prior immutable payload, exact bytes and modes, restored pin,
   capabilities, board tests and a no-write smoke brief. Preserve private
   instructions/bindings and verify them unchanged. Use fresh exact-head
   non-author QA, actual CI, fresh owner acceptance bound to the rollback PR and
   restored release commit, and the named merger on the rollback PR too.
   `workboard-update.mjs ready` checks only `PLANNED` forward update proposals
   and does not cover rollback PRs; verify rollback owner acceptance by eye on
   GitHub or from a Core checkout / `.workboard-update/trusted/scripts/` with
   `node .workboard-update/trusted/scripts/check-owner-acceptance.mjs --receipt-file <RECEIPT_FILE> --board <OWNER/REPO> --base <CURRENT_BASE_SHA> --pr <ROLLBACK_PR_NUMBER> --release <RESTORED_RELEASE_SHA> --expected-head <ROLLBACK_HEAD_SHA> --owner <OWNER_LOGIN> --actor <COMMENT_AUTHOR_LOGIN> --actor-type User --via-app false --edited false --shared-login true --confirmation-file <CONFIRMATION_JSON>`
   after confirming on GitHub that the comment is unedited and no revocation or
   blocking review exists.
4. Read back the restored default-branch bytes/modes and pin before recording
   recovery. Keep dispatch disabled while migration or rollback is unresolved;
   only the operator can resume runtime. Resuming proposals needs reviewed
   policy and current runtime evidence; rollback itself never enables anything.
