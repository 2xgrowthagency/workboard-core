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

- Who authorized this job, when, and under what standing rule or explicit decision.
- State clearly whether this brief is read-only (`scout`) or draft-only (`Merger: NONE`).

## Job

1. Concrete, bounded deliverable(s) with absolute links to any source issue or PR.
2. Required tests, checks, or verification steps. To opt into the optional
   independent post-self-check pilot, link to `docs/independent-post-self-check-qa.md`
   at the board’s pinned Core commit. Use the existing non-author QA step
   once after builder validation and self-check pass. High-stakes work requires
   a different model family on every route. Follow the pilot's recovery limit.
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
  deletion change unless explicitly authorized above.
- Keep secrets, tokens, and private client data out of issues, commits, and PRs.

## Receipt

Post back on this issue:

- PR URL(s) and full 40-character head SHA(s) (or scout report / findings for `scout`);
- focused test and check results;
- the exact-head non-author QA line (`NON-AUTHOR QA <full head SHA>: PASS|FAIL|BLOCKED`
  plus verifier identity on the next line) when independent QA is required.
  For the pilot, the verifier adds the expected and observed full head SHAs
  to that same receipt. Link both attempts if recovery was needed;
- any caveats, open questions, or blockers.
