# Independent Post-Self-Check QA

Status: portable pilot rule. It is implemented in this protocol, but no
completed live pilot has proven it yet. Treat every `PASS` under this rule as
one piece of verification evidence until pilot evidence says otherwise.

## Purpose

Opt in explicitly on the brief. This is the existing non-author QA step,
not a second check. Repository tests, required checks, the exact-head receipt
and merge authority stay unchanged.

## Sequence

For every route, use a non-author. High-stakes changes require a different
model family even when a managed verifier is available. If that is not
possible, stop and report the blocker.

1. **Builder validation and self-check.** The builder implements the change and
   runs the repository's normal validation: the tests, lint, type checks,
   builds, capability checks, and diff checks that the repository defines for
   that change. The builder records the commands and results.
2. **Open or update the pull request.** The builder records the full
   40-character lowercase head SHA of the pull request.
3. **Request the initial run.** After the self-check passes, the builder or
   its supervisor requests exactly one fresh verifier run against that exact
   head and the ticket's acceptance criteria.
4. **Verify read-only.** The verifier inspects the candidate and its evidence.
   It does not modify code, push commits, publish artifacts, approve a merge, or
   merge. The verifier posts its own receipt as a pull-request comment with
   both heads, the verdict and evidence against the acceptance criteria.
5. **Route the result.** `FAIL` and `BLOCKED` return to the builder with
   concrete findings or the exact missing input. `PASS` is verification
   evidence; the named merge authority still decides whether to merge.
6. **Refresh on a new head.** Any push that changes the head, including a fix,
   rebase, or merge commit, expires the verdict and requires a fresh run.

## Exact-Head Binding

- **One decision per repository, pull request, and full head SHA.**
  `PASS` and `FAIL` are final for that head. `BLOCKED` does not judge the
  change. Allow one recovery in total on that head, only after clearing the
  named blocker or if the first attempt produced no verdict. Record both
  attempts and the reason on the brief. If recovery is blocked or produces
  no verdict, stop and escalate. Switching verifiers never resets this limit.
- **Bind the verdict to the head.** The verdict names the full 40-character
  lowercase SHA that the verifier actually inspected. Record the expected head
  and the observed head in the same pull-request comment so a mismatch is
  visible without inference.
- **Fail closed on a mismatch.** An abbreviated SHA, a different pull request,
  a dirty checkout, an unreadable head, or an expected/observed mismatch makes
  the verdict `BLOCKED`, not `PASS`.
- **Expire on any new commit.** A verdict from an older head is historical
  evidence only. It cannot authorize merge, even when the later diff looks
  small.
- **Keep the existing receipt shape.** Post the existing exact-head receipt as
  the first two lines of the comment, then add the expected and observed heads
  below it:

  ```text
  NON-AUTHOR QA <full 40-char observed head SHA>: PASS
  Verifier: <verifier identity>
  Expected head: <full 40-char expected head SHA>
  Observed head: <full 40-char observed head SHA>
  ```

If the observed head is unreadable, report the block and missing evidence on
the brief instead of inventing a SHA or issuing a receipt. Never substitute
the expected head. A known mismatch requires a block even if the header alone
would pass the receipt checker.

## Compare the heads before accepting a pass

The verifier checks the repository and pull request, compares the expected
SHA from the builder with `git rev-parse HEAD` in a clean checkout, and
records the observed SHA and supporting evidence. Before accepting a pass,
the named merger or supervisor reads the verifier's original comment and
compares the builder's SHA, checkout evidence, receipt header, expected and
observed fields and current pull-request head. All must match in full.
Reject missing, stale, abbreviated, quoted or fenced receipts. Stop on
ambiguity, including a missing record of an earlier attempt.

Core's receipt checker validates the verdict header against the supplied SHA
and checks the verifier identity against the supplied author. It does not
check the expected and observed fields, comment formatting or checkout.
Reuse an existing advisory head check if available. Otherwise compare by
hand. Manually check any evidence the tool cannot verify. Do not add a
competing gate.

## Fallback When a Managed Cloud Verifier Cannot Run

A managed cloud verifier is optional, not a requirement. When one cannot run,
for example because the environment is unavailable, authentication is missing,
or the checkout cannot be trusted:

- Use a fresh non-author session on another model in an isolated environment.
  Use this route for the initial run if the managed verifier never started,
  or for the single recovery under the same rules. Never retry after a
  `PASS` or `FAIL`. All independence and exact-head requirements still apply.
- A pass is never merge authority. It does not approve, merge, deploy, widen
  scope, or satisfy a required check by itself.
- High-stakes changes need a verifier from a different model family than the
  author. High-stakes includes authentication, payments, data migrations,
  destructive operations, credentials, production configuration, and other
  changes the brief marks as held. If no different-family verifier is
  available, record `BLOCKED` and escalate instead of substituting a
  same-family pass.
- Record why the fallback was used and which environment produced the verdict.

## Portability Boundary

This rule stays adopter-neutral:

- No private operator state, account IDs, host paths, repository names, or
  customer data.
- No credentials, tokens, cookies, or secret values in briefs, receipts, or
  logs.
- No spend figures, budget claims, or pricing assumptions.
- No required installation of a specific vendor product, agent, or app.
- No requirement that every adopter run a managed cloud environment. A local
  isolated verifier is a valid path when it meets the independence and
  exact-head rules.

## Rollout Checklist

1. Pick one repository and one pull request for the pilot; record the owner and
   the ticket acceptance criteria.
2. Confirm the repository's normal validation and self-check commands are
   documented and pass before the independent run is requested.
3. Use the existing receipt format and compare the heads as described above.
4. Confirm read-only access to the code, permission to comment on the pull
   request and a trustworthy environment. Record the expected full head.
5. Request the initial verification. Keep the receipt, acceptance evidence
   and any recovery record on the brief. If the verifier cannot comment,
   the supervisor records the blocker; never post a verdict on their behalf.
6. Change the head only through the normal builder path; rerun verification on
   the new head and discard the old verdict.
7. Exercise the fallback path at least once, or record that it is unavailable
   and why.
8. Keep required checks, merge authority, and held-exception approvals
   unchanged.
9. Review the pilot evidence before widening the rule to more repositories.

## What Remains Unproven

Until a real pilot completes, this rule does not claim that:

- a managed cloud verifier can reliably read the exact head, authenticate, and
  produce usable acceptance evidence across environments;
- one independent run per head catches meaningful defects beyond a builder
  self-check, or that one run is the right budget;
- the fallback preserves independence when the only available verifier shares a
  model family with the author;
- the rule is cheap, fast, or operationally simple enough for routine use; and
- adopters can run it without vendor-specific setup.

Record the pilot's actual evidence, including failures and recoveries, before
treating this rule as a proven release surface.
