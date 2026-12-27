# Exact-Head Review and Non-Author QA Gate

**Who this is for:** people and agents who review, test, or merge pull requests and need the list of checks a change must pass before it is ready to merge.

Use this gate before any pull request is declared ready to merge. Independent
non-author QA verifies the delivered change against the brief; any optional
GitHub-hosted PR review (such as hosted Codex review) complements non-author QA
and does not replace it.

## Independent Post-Self-Check Run

The optional [independent post-self-check QA pilot](independent-post-self-check-qa.md)
applies only when the brief names it. Use the existing non-author QA step
once after the builder's self-check passes. High-stakes work requires a
different model family on every route. The verifier reads the code without
changing it and posts the expected and observed full heads in one receipt.
The merger or supervisor compares both with the checkout and current PR head.

`PASS` and `FAIL` are final for that head. Allow one recorded recovery in
total for a cleared `BLOCKED` result or an attempt without a verdict. A new
commit expires the verdict. A `PASS` is verification evidence, not merge authority.

## Exact-Head Rule

Every verification and merge decision is bound to one exact 40-character
lowercase Git commit SHA—the current pull-request head.

Before merge, the merger (or supervisor reporting merge readiness) must verify
that:

- the pull request's current head is the exact 40-character commit SHA recorded
  in the receipt;
- independent non-author QA inspected that exact commit SHA (when QA is
  required);
- any required GitHub-hosted review inspected that same commit SHA;
- required GitHub checks for that commit reached a terminal green state; and
- no newer commit appeared after any clearance.

A review or QA result from an older head is historical evidence only. It cannot
authorize merge, even if the later diff looks minor or GitHub reports the pull
request as mergeable.

## Non-Author QA Receipt Format

A non-author verifier inspects the pull request head read-only and posts a
comment on the pull request in this exact two-line format:

```text
NON-AUTHOR QA <full 40-char lowercase head SHA>: PASS
Verifier: <verifier identity>
```

Supported verdicts are `PASS`, `FAIL`, and `BLOCKED`:

- **`PASS`:** acceptance criteria and tests verified at the exact head.
- **`FAIL`:** defects or missing proof found; list exact findings for builder
  rework.
- **`BLOCKED`:** missing decision, access, or required tool; record the exact
  blocker and unresolved criteria.

Validate a receipt mechanically with:

```bash
node scripts/check-qa-receipt.mjs \
  --receipt-file <RECEIPT_FILE> \
  --expected-head <FULL_40_CHAR_SHA> \
  --author <BUILDER_IDENTITY> \
  --expected-verdict PASS
```

The validator extracts the verifier name after an optional `Verifier:` label
(and also accepts an unlabeled verifier name on the second line) before
comparing verifier against author. It fails closed on abbreviated SHAs,
mismatched heads, missing or placeholder verifiers, multiple conflicting
verdict headers, or author self-verification (verifier identity matching
author identity).

## Hosted Review States (When Configured)

When a target repository also runs a GitHub-hosted review (such as hosted Codex
review), classify its exact-head state as:

- **not configured:** the repository does not run hosted review;
- **pending:** a configured run or review is queued or in progress;
- **findings:** the exact-head run has one or more untriaged or valid
  unresolved findings;
- **clear:** the exact-head run completed and every finding is fixed on the
  reviewed head or rejected with durable evidence, leaving no valid unresolved
  findings;
- **blocked:** the run failed, disappeared, cannot be read, or cannot be tied
  to the exact head.

When the brief or repository requires hosted review, `pending`, `findings`, and
`blocked` all prevent merge. Absence of a run is not success. When hosted
review is not configured or not required, record that absence explicitly instead
of inventing a hosted-review head.

A run that initially reports findings may transition from `findings` to `clear`
only after exact-head triage proves every item invalid or already resolved and
records durable evidence. A valid finding cannot transition to `clear` without
a fixing commit and a new hosted review of that new head.

## Finding Triage

For every exact-head finding:

1. Read the finding, referenced code, ownership boundary, and relevant tests or
   contracts.
2. Classify it as valid, invalid, already resolved on the same head, or blocked
   on missing evidence.
3. Record the finding URL or stable identifier, classification, and concise
   evidence on the PR or brief receipt.
4. Do not let the QA verifier modify product code. QA reports the finding; the
   supervisor routes valid rework back to the builder.

Valid findings are merge blockers. The builder fixes the issue on the PR
branch, runs focused tests, and pushes a new commit. That new commit
invalidates both the previous independent QA verdict and any previous
GitHub-hosted review clearance; both gates must rerun against the new head.

Invalid findings require a concrete reason tied to code, tests, or a documented
contract. Do not dismiss a finding merely because local tests pass or another
reviewer did not report it.

## Merge Readiness

A pull request is ready for its named `Merger` only when all of the following
hold for one exact 40-character head SHA:

1. Builder proof and required tests pass.
2. Independent non-author QA is `PASS` at that exact head (verified with
   `scripts/check-qa-receipt.mjs`), or QA is explicitly waived in the brief.
3. Any required GitHub-hosted review is `clear` at that exact head, or is
   explicitly recorded as not configured/not required.
4. Every hosted-review finding is fixed and re-reviewed on the current head or
   rejected with durable evidence.
5. Required GitHub checks are complete and successful on that exact head.
6. The pull request head, builder receipt head, and QA head are identical full
   40-character commit SHAs (and hosted-review head matches when configured).
7. The brief names an authorized `Merger`, does not set `Merger: NONE`, and
   triggers no unapproved held exception (billing, ads, live production/DNS,
   credentials, destructive deletions).

GitHub mergeability alone is insufficient. Independent QA `PASS` alone is
insufficient.

## Rework Loop

1. Builder pushes exact head and posts test receipts.
2. Non-author verifier inspects exact head and posts `NON-AUTHOR QA <sha>: ...`.
3. Inspect any configured GitHub-hosted review on that same exact head.
4. If either gate reports a valid defect, route rework back to the builder.
5. Builder fixes and pushes a new head.
6. Repeat non-author QA and any configured hosted review at the new head.
7. Hand off to the named `Merger` only when all required gates are green on the
   same exact head.

Do not merge between steps, do not allow QA to edit product code, and do not
reuse a prior `PASS` after the head changes.
