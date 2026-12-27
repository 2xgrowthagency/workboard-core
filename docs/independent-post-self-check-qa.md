# Independent Post-Self-Check QA

Status: portable pilot rule. It is implemented in this protocol, but no
completed live pilot has proven it yet. Treat every `PASS` under this rule as
one piece of verification evidence until pilot evidence says otherwise.

## Purpose

Opt in explicitly on the brief. Use this run for the existing independent QA
step, not as a second verdict on the same head. The pilot governs how to
perform that step. It does not replace repository tests, required checks, the exact-head QA
receipt, or merge authority. It answers three questions:

1. When should a completed self-check be followed by an independent verifier?
2. What exactly is that verifier allowed to inspect and report?
3. When does its verdict expire?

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
3. **Request one independent run.** After the self-check passes, the builder or
   its supervisor requests exactly one fresh verifier run against that exact
   head and the ticket's acceptance criteria.
4. **Verify read-only.** The verifier inspects the candidate and its evidence.
   It does not modify code, push commits, publish artifacts, approve a merge, or
   merge. It records the expected head, the observed head, and a
   `PASS`/`FAIL`/`BLOCKED` verdict.
5. **Route the result.** `FAIL` and `BLOCKED` return to the builder with
   concrete findings or the exact missing input. `PASS` is verification
   evidence; the named merge authority still decides whether to merge.
6. **Refresh on a new head.** Any push that changes the head, including a fix,
   rebase, or merge commit, expires the verdict and requires a fresh run.

## Exact-Head Binding

- **One run per repository, pull request, and full head SHA.** A second
  verdict-generating run on the same head is not allowed merely to look for a
  different answer. If an attempt failed for infrastructure reasons and produced
  no verdict, one recovery attempt is allowed; record both attempts.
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

## Verifier-Side Contract to Adopt

Use the following requirements from the proposal in
<https://github.com/2xgrowthagency/2x-agent-os/pull/91> for the verifier-side
receipt matcher. The proposal matches advisory QA receipts to the pull-request
head. It does not treat a missing, stale, abbreviated, quoted, or fenced receipt as
success. The proposal is not proof of an installed or working check.

Check the original comment and compare the requested, checked-out, reported
and current pull-request heads before accepting a pass. Core's receipt checker
validates the verdict header and identity, not the expected and observed
fields, comment formatting or checkout. Stop if evidence is missing or
ambiguous.

Workboard Core keeps this process rule. It does not add a second checker or a
competing receipt format. If an adopter already runs a head-matching advisory
check, reuse it and fix its inputs rather than layering another gate beside it.

## Fallback When a Managed Cloud Verifier Cannot Run

A managed cloud verifier is optional, not a requirement. When one cannot run,
for example because the environment is unavailable, authentication is missing,
or the checkout cannot be trusted:

- Use a fresh non-author session on another model in an isolated environment.
  Count this as the original run or its one allowed recovery, never as a
  retry after a verdict. The same read-only, exact-head, expected/observed-head, and expiry rules
  apply.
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
3. Adopt the exact-head receipt shape and the verifier-side head matcher
   referenced above; do not add a competing gate.
4. Confirm the verifier has read-only access and a trustworthy environment, and
   record the expected full head before the run starts.
5. Run exactly one independent verification; record the observed head, verdict,
   acceptance evidence, and any recovery attempt.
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
