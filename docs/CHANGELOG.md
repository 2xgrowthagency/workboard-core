# Workboard Core changelog

**Who this is for:** operators and agents deciding which changes matter for
an existing board or a new one.

Dates are commit dates on `main` (UTC), not release dates. A merge makes a
change available in Core’s source. It does not publish a stable update, change
an existing board or start automation. The [release records](releases/README.md)
explain compatibility and migration. Through December 22, 2026, the repository
had no [GitHub releases](https://github.com/2xgrowthagency/workboard-core/releases)
or tags, and the [stable v2 channel](https://github.com/2xgrowthagency/workboard-core/blob/5608699476c06cb7392a03042d5af8fe19434ae5/channels/stable-v2.json) listed no updates.

## Unreleased

- **The retired Linear engine is gone.** Core no longer carries
  `scripts/linear-single-writer.mjs`, its tests or the
  `workboard-control-cycle` skill. The engine gave up its lock before it had
  finished writing, so two controllers could write at once. A board's own copy
  is not changed and still has that fault: do not run it. If a check on your
  board downloads these files from Core's `main`, it now fails until you
  [point it at a fixed commit or retire it](adopter-readiness.md#removed-v1-files).
  Other boards need no changes.

- **Ask your agent for a complete ticket.** The new
  [create-ticket skill](skills/create-ticket/SKILL.md) fills in all nine brief
  fields, keeps your exact limits and requested proof, and checks for
  overlapping work. If a decision is missing, it asks you for it instead of
  guessing. It works on any board without a company handbook, plugin or
  installation. It drafts by default and never files or starts a job without
  separate permission. New boards link it. If your board's README does not, give
  your agent [this link](https://github.com/2xgrowthagency/workboard-core/blob/main/docs/skills/create-ticket/SKILL.md);
  board files need no changes.

- **Choose which incoming jobs to start.** Even a trusted teammate’s agent
  may lack context. Review each proposal privately, revise and accept it,
  decline or wait. Before adopting, [adjust pickup rules](releases/st-031-operator-acceptance.md)
  so neither posts nor work begin on a label or claimed approval alone.
  No live board changes automatically.

- **Follow one published rulebook without changing board files.** New manual
  and full boards check shared requirements by default at next use. There is
  no stable publication yet: draft only until a release verifies. Existing
  owners can [review an in-place transition](board-transition.md) after
  publication. Keep the starter or installed pin. No automatic file writes,
  enrollment, schedules or dispatch.

- **Require the board owner to accept every update revision.** Board update and
  rollback pull requests now require an unedited, authenticated `OWNER ACCEPT`
  comment from the accountable human owner named in trusted board policy, bound
  to the exact board, current base, pull request, release commit and full head,
  plus a recorded separate confirmation file and direct merger confirmation
  whenever a shared login cannot prove human intent. `workboard-update.mjs ready`
  enforces this on forward update proposals; manual boards and rollback pull
  requests verify receipts with `scripts/check-owner-acceptance.mjs`. Nothing is
  published or enrolled yet. Boards with an older trusted copy need a
  [separately reviewed refresh](board-update-proposals.md) of all seven scripts
  and `owner` / `shared_owner_login` policy fields after release.
- **Check shared rules without replacing board files.** Core can now prepare
  one [public checklist and matching data](shared-rules.md) for a reviewed
  release. Readers stop on stale or withdrawn evidence. Nothing is published
  or connected yet. Keep your current setup; no action is needed.

- **See what belongs in Core and where it is headed.** The
  [strategy](https://github.com/2xgrowthagency/workboard-core/blob/main/STRATEGY.md)
  now covers the core ideas, where Core stands today and how to judge a change.
  It sets a direction to turn updates on by default. That is not built yet:
  updates stay off, and boards need no changes.
- **Catch repeat defects before release.** The [release guide](../RELEASE.md#turn-recurring-defects-into-checks)
  asks maintainers to show that a check catches the original problem and
  accepts the fix. This does not change merge permissions or board setup.
- **Run Core's tests without being asked for your signing key.** If you sign Git
  commits automatically, the tests could ask for your key dozens of times and
  fail if you refused. They now ignore your Git settings, so no workaround is
  needed. Boards need no changes.
- **Run the board update check from standard input.** The update workflow can
  now read the board policy without mistaking `-` for a filename when it loads
  the updater, channel reader and adopter. Boards with an older trusted copy
  need a [separately reviewed refresh](board-update-proposals.md) of all six
  scripts from the same verified release. Update proposals never replace them.
  Core also checks committed whitespace in pull requests and pushes to the
  main branch, not just uncommitted edits.
- **Keep a repeated option from hiding a lock.** The target checker now stops
  on duplicate options or missing values instead of letting a busy target look
  available. Pass each option once with its own value. The capability and
  release checks also reject lists where a single text value is required.
  Valid commands and manifests need no changes.
- **Run the Git check on any computer name.** A name with a space, apostrophe
  or accent made the Git check stop on its own lock and leave the lock behind.
  The lock now records a plain version of the name. If an earlier run left one
  behind, follow the [recovery procedure](known-issues-and-recovery.md#git-authentication-or-synchronization-fails):
  first save a copy of its `owner.json` and confirm that its owner is no longer
  running. Only then delete `workboard-root-preflight.lock` from the board's
  Git folder, and run the Git check again.
- **Check a computer before installing software.** The optional
  [fleet inventory](fleet-inventory.md) helps you compare current hardware,
  free space and tools with software requirements. Use a private copy at
  `adopter/fleet-inventory.md` and leave the managed template unchanged.
  No setup change is required.
- **Choose the right board before setup.** Quick setup creates a manual board
  with no in-place upgrade. For supervision or managed updates, use the
  [full setup guide](new-workboard-initialization.md). It checks Git before
  edits and after pushing. The shipped tests now accept board-specific
  instructions and strategy. Existing boards need no configuration changes.
- **Load each release with fewer Git commands.** Update checks and proposals
  now read all of a release’s files at once instead of starting Git for each
  file. They finish sooner and use less computing power. The same hash, file
  mode and missing-file checks still apply. Boards need no changes.
- **Distinguish available tools from deliberate exclusions.** The
  [private setup form](../templates/local-operator-setup.md) adds two optional
  sections so agents can see what you use and what not to reconnect. Copy them
  into your private board if useful. Board creation still asks only for a name.

## December 2026 — GitHub issue boards

- **December 22 · Set up a private board by name.** An agent can now follow the
  [setup guide](agent-setup.md) to create a private repository with a brief
  template and a record of the Core commit it used. No fork or scheduler is
  needed. For a new board, give the agent a name and use a GitHub sign-in
  allowed to create private repositories. Existing boards need no changes.
  [Setup change](https://github.com/2xgrowthagency/workboard-core/commit/5608699476c06cb7392a03042d5af8fe19434ae5)
- **December 16 · Check for updates without installing them.** The
  [read-only checker](https://github.com/2xgrowthagency/workboard-core/commit/dd46831aed387da1c64c7cdf78cae00ce60e1513) verifies the history of stable updates against
  the board’s accepted starting point. [Update proposals](https://github.com/2xgrowthagency/workboard-core/commit/4dba12d785c515cfee01be3624a7c99ff7fe0730) let a board
  review compatible changes before accepting them. No action is required.
  To receive proposals, [opt in separately](board-update-proposals.md).
  [Agent OS guidance](https://github.com/2xgrowthagency/workboard-core/commit/081f830ff631450301d4b4fb4a37044bd5714a9e) does not enroll a board in updates or activate it.
- **December 11 · Find the right guide.** A [team setup prompt](https://github.com/2xgrowthagency/workboard-core/commit/5513bbb0767982c8a4b18738928938a6fb55a632) and
  [audience notes](https://github.com/2xgrowthagency/workboard-core/commit/5be26c0c0af6514dbbaf953d908bbd156704d128) help agents and people choose where to start.
  No board changes are needed.
- **December 8 · Breaking change: GitHub issues replace the file queue.**
  [Protocol 2.0.0](https://github.com/2xgrowthagency/workboard-core/commit/86120a5d2cf4bc6cb2bf71dec6437248a67a2df5) puts the brief, progress and proof together on the
  operator’s issue. Six roles separate who requests, supervises, builds,
  verifies and merges work. An independent check applies only to the exact
  commit reviewed, so a new push needs fresh verification.

  **Moving from v1?** Replace task packets with [issue briefs](../templates/issue-brief.md),
  retire v1 queue and Linear sync jobs, and [check QA receipts](github-codex-review-gate.md)
  against the full commit ID. Boards already using issue briefs need no queue
  migration. See the [migration notes](releases/st-025-current-operating-model.md).
- **December 7 · Reuse terms are explicit.** The [documentation update](https://github.com/2xgrowthagency/workboard-core/commit/c01543b578c1bb8d26293d0b40b3a6bd326094ec)
  added the [MIT license](https://github.com/2xgrowthagency/workboard-core/blob/5608699476c06cb7392a03042d5af8fe19434ae5/LICENSE). Keep the copyright and permission notice
  when distributing copies or substantial portions.

## Earlier in 2026 — Workboard Starter and v1

These milestones explain older boards, not steps to repeat today. Use the
[current workflow](workboard-workflow.md) for new work.

- **September 7 · Preview an upgrade.** [Readiness checks](https://github.com/2xgrowthagency/workboard-core/commit/c18a00b95c001811ae2738cd1759f7a77a1abf15) compared
  board files with a known Core revision and proposed a patch, so operators
  could spot local changes before replacing anything.
- **August 20 · Workboard Starter became [Workboard Core](https://github.com/2xgrowthagency/workboard-core/commit/d3b977ca7295fe8dbfcfb3415e234ce5bbb8a790).** The new
  name distinguished the shared protocol from each operator’s own board.
- **August 14 · More predictable scheduling.** Linear boards counted only
  [live workers](https://github.com/2xgrowthagency/workboard-core/commit/528ae2711f66a879258ce22f298ea8de9a284ca9) toward capacity and used a [consistent order](https://github.com/2xgrowthagency/workboard-core/commit/a7ece478fc33e79a4698a994f61dd4f805237abb)
  to choose the next ready item. Stale workers no longer took up slots.
- **August 13 · Safer handoffs.** [Cloud work](https://github.com/2xgrowthagency/workboard-core/commit/b5bd756fa6fec452372e38123e0e14e61ce25aa1) kept a local record
  for review. The [Linear workflow](https://github.com/2xgrowthagency/workboard-core/commit/e8e7c838273cccda59c6d424fe8ee3a4384de635) limited who could update shared
  state and [checked completion](https://github.com/2xgrowthagency/workboard-core/commit/8073d67b2365c30b663435d023c357651daaf72d) before sending work to QA.
- **July 30 · Isolate parallel changes.** [Separate Git worktrees](https://github.com/2xgrowthagency/workboard-core/commit/91e86172ee30af7bd289a1a4782b32a8e19ba269)
  became the default for implementation and independent review in Git projects,
  reducing the chance of overwriting another worker’s edits.
- **July 17 · Catch stale work.** [Git checks](https://github.com/2xgrowthagency/workboard-core/commit/932bcc84593dc294dd7ca2e0adecea6501d8216b) stopped work on an
  unsafe checkout. [Hosted reviews](https://github.com/2xgrowthagency/workboard-core/commit/8c3f95a830549506772a3f025be055d06bf824be) had to match the latest commit.
  [Versioned capabilities](https://github.com/2xgrowthagency/workboard-core/commit/671c6662af369ca1a2a423a3cafe46637b9e7e23) made it possible to check which features
  a board supported.
- **July 10 · Separate building from checking.** The [independent QA flow](https://github.com/2xgrowthagency/workboard-core/commit/e8e3edc2fb1cc438fec9d6224fa306e4089f5f52)
  gave someone other than the builder responsibility for checking the result.
- **July 3 · Workboard Starter.** The [first commit](https://github.com/2xgrowthagency/workboard-core/commit/6659e03669124a92ef896f825b5c38680b47d88e) described a
  Git-backed queue where workers claimed tasks and recorded proof for review
  instead of relying on chat history. This is the earliest verified commit;
  the first publication date is unknown.
