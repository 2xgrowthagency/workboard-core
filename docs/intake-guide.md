# Intake Guide: Writing GitHub-Issue Briefs

**Who this is for:** people who write tasks for agents. It shows how to write a clear task (a GitHub issue) so the work gets done right the first time.

A Workboard brief is a GitHub issue on the operator's workboard repository. It
is the durable contract handed from the operator or outer loop to the local
execution supervisor (firstmate), builder, non-author verifier, and merger.

Start from [`templates/issue-brief.md`](../templates/issue-brief.md).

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
