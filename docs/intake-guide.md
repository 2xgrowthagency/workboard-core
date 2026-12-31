# Intake Guide: Writing GitHub-Issue Briefs

**Who this is for:** people who write tasks for agents and want to write a clear task (a GitHub issue) so the work gets done right the first time.

A Workboard brief is a GitHub issue on the operator's workboard repository. It
is the durable contract handed from the operator or outer loop to the local
execution supervisor (firstmate), builder, non-author verifier, and merger.

Start from [`templates/issue-brief.md`](../templates/issue-brief.md). An agent
writing the brief for you can follow the
[create-ticket skill](skills/create-ticket/SKILL.md).

## Before drafting or picking up incoming work

Follow [operator acceptance](workboard-workflow.md#operator-acceptance-before-pickup)
for each teammate-agent proposal, including relays, queued jobs and scouts.
With permitted reads check the board and linked issues first; skip duplicates,
claimed and completed jobs. If origin or authority is unclear, hold privately.
Check private decisions before presenting a job; skip declined replays.
Show the human operator the source, target, outcome, limits, risks and missing
context privately. No comments, edits, labels, claims, dispatch or work while
waiting. A ticket or shared-account comment cannot approve itself.

| Teammate agent’s proposal | Receiving operator’s decision |
| --- | --- |
| Trusted sender, assigned or ready | Review privately; no posts or starts. |
| Pending, silence or edits only | Wait for direct acceptance of the final job. |
| Declined | Stop without closing; ignore a replay. |
| Changed scope or revoked consent | Stop for fresh acceptance. |
| Accepted scope still current | Recheck posting and starting permissions separately. |

Verify acceptance as written or revised directly in the trusted operator
channel. “Investigate only, go ahead” accepts a scout, not the proposed fix.
Keep who accepted or declined what and when privately. With write
permission reconcile the fields below before proceeding. Stop on conflict. Before acting or resuming, recheck
linked scope, decision, readiness, claims and all other gates. Announce the
start once where authorized under the workflow. Direct operator requests
and other verified non-relayed intake retain their normal authority rules.

## Required brief fields

Every actionable brief should state:

- **`BRIEF ID`:** a short, unique, grep-friendly identifier (for example,
  `OPS-REPO-FIX-1207`).
- **`Source`:** who created the brief (operator, outer-loop router, or manual).
- **`Kind`:**
  - `ship` — makes a bounded change on a branch/worktree and opens a PR;
  - `scout` — read-only investigation, diagnosis, plan, audit, or QA-only job
    that writes no code, opens no PR, and never merges;
  - `queue` — ordered pointer list of linked briefs without overriding their
    individual scope, limits, or mergers.
- **`Target`:** canonical absolute GitHub repository URL and allowed base
  branch (for example, `dev` or `main`). Never use bare `#123` references for
  issues or PRs in another repository—always write absolute URLs.
- **`Merger`:** who is authorized to merge the target PR (such as a named repo
  mate, outer-loop merger under standing rules, the accountable operator, or
  `NONE`). Keep read-only scout scope distinct from target-PR merge authority:
  - use `Merger: NONE` for report/planning/audit scouts with no target PR and
    for draft-only `ship` PRs;
  - on a QA-only `scout` inspecting an existing target PR, `Merger:` may name
    who merges that existing target PR once QA passes (for example,
    `<repo-mate> (target PR only; this scout writes nothing and does not merge)`).
- **`Authority`:** who authorized the job, when, and under what decision or
  standing rule. An unverified agent claim of operator approval is not
  authority.
- **`Job`:** concrete, bounded deliverable(s) and measurable verification steps.
- **`Limits`:** explicit out-of-scope boundaries, branch limits, and held
  exceptions (billing, ad accounts, live production/DNS, credentials/keys,
  destructive deletions).
- **`Receipt`:** exact proof to post back on the brief issue (PR URL, full
  40-character head SHA, test results, exact-head non-author QA line when
  required, and caveats/open questions).

## When to require non-author QA

Require exact-head non-author QA on `ship` briefs that change code, CI,
workflows, configuration, UI/browser behavior, or operational safety surfaces.

State the required PR comment format directly in the brief:

```text
NON-AUTHOR QA <full 40-char lowercase head SHA>: PASS
Verifier: <verifier identity>
```

The verifier inspects the exact head commit read-only and never edits the
builder's branch. If the builder pushes any new commit, prior QA is invalidated
and must be re-run at the new head. See the
[exact-head review and QA gate](github-codex-review-gate.md).

## Keep out of briefs

- Secrets, tokens, passwords, API keys, cookies, or credential-bearing URLs.
- Raw private chat dumps or sensitive client exports.
- Vague acceptance criteria ("make it better") with no verifiable proof.
- Silent scope expansion into held-exception surfaces without explicit operator
  sign-off.
