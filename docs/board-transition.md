# Connect an existing board in place

**Unreleased.** New quick and full boards follow the published stable-v2
requirements by default. An empty channel means draft only, not a pass or a
fallback to source. Existing boards are **unconverted** until checked. Offer
this once at the next authorized setup or maintenance visit. Core cannot find
or enroll a private repository. No company tools, agents or schedules required.

## With GitHub alone

1. Compare the live private repository ID, owner/name, default branch and full
   base commit to the trusted private setup record. Identify the accountable
   human from that base and verified ownership, not the organization, PR or
   sign-in alone. If unclear, stop for the owner. Check private decisions,
   update policy, holds, open and closed proposals and outstanding writes.
   Respect a pause or refusal; don't offer again without explicit reconsideration.
   The default off file policy is not a refusal. Honor its pause when opted
   into notes or proposals, and always honor an explicit migration hold.
   An off file writer stays off. Never interpret a file opt-in as read consent.
2. Check the **whole baseline** below. Review private instructions for conflicts.
   On conflicting edits, missing files, mixed installations, duplicate pins, unsafe types,
   unsupported versions or doubt, report unconverted, affected paths and reason
   privately. Leave every file alone. The owner must reconcile the differences
   in a separate review, preserving local wording and stronger holds. Never
   reinitialize, copy Core over a board or change issues, history or settings.
3. Open the [current publication](https://github.com/2xgrowthagency/workboard-core/blob/main/channels/current.md)
   and follow its linked steps at the released source. If absent or blocked,
   prepare a private draft only. Otherwise show the owner the exact instruction
   diff, reason, release and publication, access needed and rollback. Only with
   local write authority, propose one single-commit PR on the verified base.
   No other open proposal. Never send private data to Core. A closed unmerged
   proposal is a decline. On interruption, inspect the actual branch, PR and
   merge result before proceeding; never repeat an uncertain write.
4. Require the [owner acceptance gate](board-update-proposals.md#merge-handoff-owner-acceptance-and-adoption-readback)
   on that PR. Use the current **published source commit** for `Release`, not
   the starter or installed pin. Read all authenticated comments and reviews;
   require the unedited owner comment, and separate direct confirmation if the
   owner login may be shared. Recheck identity, policy, custody, holds, checks,
   applicable exact-head independent QA, named merger, publication and decision
   immediately before merge. Changed publication, base or head needs fresh
   review and consent. A revocation or unknown outcome stops the merge. Use an
   expected-head guard. Protocol cannot prevent an administrator bypass.
5. After a confirmed merge check the entire resulting tree against the base
   plus only that diff. Confirm the private repository and issues are intact.
   Record the outcome privately. On mismatch, stop for the owner. To revert,
   propose the inverse diff against the current base with the same gates and
   fresh owner acceptance. Don't undo completed work or alter installed files.
   A declined file update never disables existing shared checks.

## Which change to propose

- **Quick:** read the single starter commit in README. Verify its provenance on
  canonical Core main and [render all three originals](agent-setup.md#step-6-add-the-board-files)
  using the original name and owner. Compare bytes and regular modes, including
  the issue form. Identify owner edits and keep them byte-for-byte. Stop if the
  pin or either reference is missing, changed or duplicated, or only one has
  switched. For the fixed starter replace only the sentence beginning
  “This board follows Workboard Core” with the first paragraph under
  [Workboard Core pin](../templates/board/README.md#workboard-core-pin).
  Replace the AGENTS introduction from “It follows” through “before handling
  briefs.” with a blank line and the [shared section](../templates/shared-reads.md).
  Keep the original source pin, form and all other text. With both shared
  references intact, even with added local holds, no PR is needed. Never run full adoption on a starter.
- **Full:** resolve the trusted private installation record to one immutable
  Core commit. Verify the [entire inventory](adopter-readiness.md), including
  manifest, hashes and modes at that commit. No missing or differing entries
  allowed. Prepend the [shared section](../templates/shared-reads.md) and one
  blank line to local `AGENTS.md` by owner review only. If already present
  exactly once at the start, no change. Keep the remaining bytes, installed pin,
  issue form, tools, workflows, private bindings and update policy untouched.
  Keep `AGENTS.md` within 150–500 words. If the addition would exceed 500,
  stop for the owner to shorten local text in a separate review. This is not a
  managed patch. Never give the file updater access to private instructions.
- **Older or unknown:** without a verifiable starter or supported v2 inventory,
  stop. Use the [historical migration report](stable-v2-channel.md) and a
  separately reviewed baseline repair, not an assumed pin. If a reader cannot
  handle the published version or has retired, use the supported manual path
  or separately review a reader upgrade. Never pass using old rules.

## Optional trusted local checks

Use a reviewed Core checkout with `scripts/board-transition.mjs` and templates,
not code from a proposal. Functions read committed Git objects; they do not
write files, open PRs, authenticate assertions, grant authority or merge. Pass
fresh trusted observations from the procedure above, never proposal JSON.
Exceptions are stops. Keep output private (it may include local instructions).

- `starterFiles(core, source, board)` renders a verified source for `owner/name`.
  `inspectSetup({core,source,board,repo,base})` checks a committed starter prefix
  for setup replay only. `core` and `repo` are trusted Core and board Git caches.
- `inspectTransition(input)` takes those same fields (`source` is the installed
  commit for full), numeric repository `id`, `kind` quick/full, `owner` login,
  `private`, `identityVerified`, `sourceVerified`, `policyClear` all true,
  `branch` (verified default branch), `sharedLogin` (default true) and `state` eligible/paused/declined. Verify pins
  against canonical history independently. If a tracked updater pin exists,
  require `pinVerified: true` only after [checking that pin](stable-v2-channel.md)
  and its publication against the installation record. Eligible means no prior refusal,
  pause or unresolved write; policyClear includes manual review of local text.
  Returns HELD, FOLLOWING or UNCONVERTED with proposed replacement bytes.
- `await checkTransition(input, pr, client)` repeats inspection on the live
  base with the [trusted reader client](shared-rules.md#trusted-local-integration).
  Supply observed `board`, repository `id`, `base`, `number`, `head`, `author`,
  `qaActor`, `publication`, `release`, complete `records` for `evaluateOwnerConsent`,
  `confirmation` and independently verified `humanConfirmed` for shared logins.
  Require `open`, `onlyProposal`, `historyComplete` and `checksPassed` true
  after checking steps 1–4. CHECKED_ONLY is not merge permission.
- `verifyTransition(input, checked, merged)` uses the original input and kept
  check result with the freshly confirmed `board`, `id`, `base`, `number`, `head`,
  merged `commit`, `private: true` and `confirmed: true`. Expect FOLLOWING.

## Maintainers: before first release or pilot

Obtain separate approval for each. Before publication meet the [protected
promotion checklist](shared-rules.md#maintainers-separate-promotion-only),
including trusted observers, permanent evidence, compatible readers, tested
withdrawal and correction, and disposable quick, full and outside rehearsals.
Verify name-only creation, replay, both transitions, refusal, interruption,
owner gate and manual checks. Before a private pilot also obtain the specific
board owner's permission, confirm exact target and custody, backup and restore,
local policy, access limits, monitoring, stop conditions and a named rollback
owner. Start read-only. No writer, scheduler or live dispatch follows from this.
