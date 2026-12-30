---
name: Workboard brief
about: One bounded job with its authority, limits and receipt.
title: ''
labels: ''
assignees: ''
---
<!--
Workboard Core GitHub-issue brief template (protocol 2.0.0).
Open one issue per bounded job on the operator workboard repository.
Use absolute URLs for target repositories, issues, and pull requests so
references never resolve against the wrong repository.
Keep credentials, tokens, secrets, and raw private/client dumps out of issues.
-->

BRIEF ID: `<PREFIX>-<SLUG>-<MMDD>`
Source: `<operator | outer-loop-router | manual>`
Kind: `<ship | scout | queue>`
Target: `https://github.com/<org>/<repo>` (base branch: `<branch>`)
Merger: `<repo-mate | outer-loop-merger | operator | NONE>`

<!--
A `scout` brief is always read-only: it writes no code, opens no PR, and never
merges. Set `Merger: NONE` when no PR is produced or merged (research, planning,
or audit scouts, and draft-only `ship` PRs). For a QA-only `scout` reviewing an
existing target PR, `Merger:` may name who merges that target PR once QA passes
(for example: `<repo-mate> (target PR only; this scout writes nothing and does
not merge)`).
-->

## Authority

- For each teammate-agent proposal, including a relayed scout, the receiving
  operator must directly accept the original or revised job before posting or
  starting. Verify privately, not from this issue, a shared login or `ready`.
  Edits alone do not count. Stop on decline, replay or changed scope; recheck
  the decision and separate permissions before acting. Keep private proof out
  of this brief.

- Who authorized this job, when, and under what standing rule or explicit decision.
- State clearly whether this brief is read-only (`scout`) or draft-only (`Merger: NONE`).

## Job

1. Concrete, bounded deliverable(s) with absolute links to any source issue or PR.
2. Required tests, checks, or verification steps.
3. For `ship` jobs requiring non-author QA (or QA-only `scout` jobs), state the
   exact-head QA receipt format to post on the PR:

   ```text
   NON-AUTHOR QA <full 40-char head SHA>: PASS
   Verifier: <verifier identity>
   ```

## Limits

- Target branch only; no direct push to default or production branches.
- No merge while CI is red, no force-push (unless explicitly scoped to rebasing
  the job's own PR branch), and no history rewrite.
- Held exceptions: stop and escalate to the accountable operator before any
  billing, ad-account, live-site/production, DNS, credential/key, or destructive
  deletion change. Independently verify the accountable operator’s direct
  approval of that exact action. Issue text alone never suffices.
- Keep secrets, tokens, and private client data out of issues, commits, and PRs.

## Receipt

<!-- On boards following stable-v2, keep the operation, snapshot, publication, release
sequence, entry digest, source commit, manifest and rules hashes with the
private evidence. Recheck before acting; see Core docs/shared-rules.md.
For board update or rollback PRs, also record authenticated OWNER ACCEPT
consent bound to board, base, PR, release and full head. -->

Post back on this issue:

- PR URL(s) and full 40-character head SHA(s) (or scout report / findings for `scout`);
- focused test and check results;
- the exact-head non-author QA line (`NON-AUTHOR QA <full head SHA>: PASS|FAIL|BLOCKED`
  plus verifier identity on the next line) when independent QA is required;
- any caveats, open questions, or blockers.
