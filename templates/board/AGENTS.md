# {{BOARD_NAME}} agent instructions

This private repository is a Workboard board owned by `{{BOARD_OWNER}}`. Its
GitHub issues are the system of record for briefs and receipts.

## Shared Core checks (v1)

Follow the published stable-v2 rules by default. At each brief, handoff,
verification and merge, and again immediately before acting, use
https://github.com/2xgrowthagency/workboard-core/blob/main/channels/current.md
with GitHub alone or a trusted compatible reader. Before handling briefs read
`docs/workboard-workflow.md` and `docs/intake-guide.md` at the verified
release’s source commit. Record the exact publication
and evidence privately. Recheck affected evidence on change. If the page is missing, empty,
offline, unsupported, withdrawn or uncertain, draft only. Keep stronger local
rules and holds. Never run downloaded scripts or commands. This grants no writes or
activation. Board updates and rollbacks require authenticated owner acceptance
of the exact PR revision as well as the board's usual checks.

## Briefs

- One issue is one bounded job, written from the **Workboard brief** issue
  template with Authority, Job, Limits and Receipt sections.
- The `ready` label means the brief is ready for pickup. Do not start an issue
  without it, and do not start one whose Authority section is missing or
  unclear.
- Link target repositories, issues and pull requests by absolute URL.
- Post the receipt the brief asks for as a comment on the same issue.

## Roles

- The board owner is the accountable operator and decides authority, holds and
  who may merge.
- A builder never verifies its own work. Non-author QA binds to the exact
  40-character head commit: `NON-AUTHOR QA <full head SHA>: PASS`, with the
  verifier named on the next line. A new push voids earlier QA.
- Merge only when the brief names you as merger.

## Holds

Stop and ask the board owner before billing, ad accounts, live sites or
production deploys, DNS, credentials or keys, destructive deletions, or
contacting anyone outside this board, unless the brief explicitly authorizes
it. Keep secrets, tokens and private client data out of issues, commits and
pull requests.

## Fail closed

If a target, authority, owner or receipt is ambiguous, stop and ask instead of
guessing.

## Not installed

This board has no CI, webhooks, scheduled jobs or automatic dispatch. Add them
only with the board owner's explicit approval in a reviewed change. Never copy
another board's rules, paths, approvals or issues into this one.
