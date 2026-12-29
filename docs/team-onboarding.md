# Team Onboarding

> Quick start for manual boards only: point your agent at this repository and say "I want to set this up". It asks for your workboard's name, creates your private board and returns its link by following [docs/agent-setup.md](agent-setup.md).

**Who this is for:** new team members and their agents who want to get from zero to working on the live Workboard, step by step.

Use this guide to onboard a new operator onto the live Workboard operating
model. It supports both non-engineering operators running a lightweight manual
GitHub-issue board and engineering operators running a supervised local
execution loop.

## Choose the Right Operating Lane

| Lane | Who it fits | What you need |
| --- | --- | --- |
| **Manual issue board** | Non-engineering operators, project managers, or anyone tracking issues manually. | A private `<operator>-workboard` GitHub repo created by [agent setup](agent-setup.md), GitHub access, and `templates/issue-brief.md` (no local Node.js, shell, or supervisor setup required). |
| **Supervised board** | Operators delegating repo work to a local supervisor (firstmate) and builder/verifier workers. | Private `<operator>-workboard` repo, Git, Node.js 22, GitHub CLI auth, verified local checkouts, and an explicit initialization record. |

Keep automated dispatch disabled during onboarding. Never copy another
operator's private bindings, paths, credentials, or standing approvals.

## Core Mental Model (15 Minutes)

Every participant should understand the three-layer split and six roles from
[how Workboard works](workboard-workflow.md):

1. **An organization governance repository** (optional; 2x Growth Agency uses
   `2x-agent-os`) holds company policies, shared skills, the repository
   directory, and model routing.
2. **`workboard-core`** holds the shared task-handling contract and validators.
3. **`<operator>-workboard`** holds your live GitHub-issue briefs, receipts,
   and private tailoring.

Key rules to internalize:

- **One system of record:** GitHub issues on `<operator>-workboard` hold the
  brief and receipt. Always link target repos, issues, and PRs by absolute URL.
- **Role separation:** builders do not verify their own work; verifiers do not
  edit code; held exceptions (billing, ads, live sites, DNS, credentials,
  deletions) stop for direct operator approval.
- **Exact-head proof:** non-author QA binds to the exact 40-character PR head
  SHA (`NON-AUTHOR QA <full head SHA>: PASS` with verifier on the next line).
  Any new push invalidates earlier QA.
- **Fail closed:** if a target, authority, or receipt is ambiguous, stop and
  ask instead of guessing.

## Hands-On Walkthrough

For both tracks on new or converted boards, [verify shared rules](shared-rules.md)
before proceeding. If no release verifies, draft only.

### Track A: Manual Issue Board (No Local Runtime Needed)

1. Open your `<operator>-workboard` repository on GitHub, or have your agent
   create it with [agent setup](agent-setup.md).
2. Create one harmless `scout` brief using
   [`templates/issue-brief.md`](../templates/issue-brief.md) with
   `Merger: NONE` and an absolute link to a real read-only target.
3. Confirm the brief states `Authority`, `Job`, `Limits`, and `Receipt`.
4. Practice reviewing a receipt comment and closing the issue only after the
   requested proof is posted.

### Track B: Supervised Local Board

A board created with quick setup lacks the scripts and tests below but can
[follow shared rules in place](board-transition.md) without installing them.
Follow the [full setup guide](new-workboard-initialization.md)
to create a separate board in an empty private repository.

1. Validate the local checkout from the repository root:

   ```bash
   node scripts/check-workboard-git-preflight.mjs --repo "$PWD"
   node scripts/check-workboard-capabilities.mjs --repo "$PWD"
   node --test tests/*.test.mjs
   git diff --check
   ```

2. Record your operator roles, standing holds, and verified target repositories
   in a private copy of
   [`templates/local-operator-setup.md`](../templates/local-operator-setup.md).
   After setup, the optional **Tools and Subscriptions** and **Left Out on Purpose**
   sections tell agents which tools you use and what to leave disconnected.
3. Run the no-write smoke brief from
   [initialize an operator workboard](new-workboard-initialization.md#phase-3-required-no-write-smoke-brief)
   and verify `SMOKE_TEST_OK` is posted without duplicate dispatch.
4. Practice validating an exact-head QA receipt with
   `scripts/check-qa-receipt.mjs` and a target custody check with
   `scripts/check-workboard-target-lock.mjs`.
5. Commit your private
   [`templates/workboard-initialization-record.md`](../templates/workboard-initialization-record.md)
   before requesting operator approval to enable any recurring dispatch.

## Exit Criteria

An onboarded operator can:

- explain what belongs in an organization governance repository (if any),
  `workboard-core`, and `<operator>-workboard`;
- write a bounded GitHub-issue brief with explicit authority, limits, and
  merger;
- identify held exceptions that require direct operator approval;
- read an exact-head non-author QA receipt and know when a new commit
  invalidates it; and
- state honestly whether their board is manual-only or supervised-active.
