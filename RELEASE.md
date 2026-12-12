# Release Process

Use this checklist for every release that includes a production-derived
Workboard Core upgrade.

1. Create or identify a public Workboard Core issue or release URL that explains
   the generalized behavior.
2. Update the synchronized protocol surfaces together:
   `docs/workboard-workflow.md`, `docs/new-workboard-initialization.md`,
   `templates/issue-brief.md`, focused tests under `tests/`, and any affected
   validators or guides.
3. Add a record based on `templates/upstream-sync-record.md` under
   `docs/releases/`. Leave older release records intact; do not rewrite history.
4. Declare compatibility as `backward-compatible`, `behavior-change`, or
   `breaking`, and state `migration_impact` explicitly. Use `none` only when no
   operator or adopter changes are needed.
5. Set `downstream_adoption_reference` to the same public Core issue or release
   URL as `source_reference`.
6. Remove non-portable details: host-specific absolute or home paths, saved
   automation identifiers, private operator/client identities, credentials, and
   host-private persistence assumptions.
7. Reconcile `workboard-capabilities.json`: update `protocol_version`,
   compatibility classification, `starter_sync` coordinate (kept under its
   schema-1 field name for reader compatibility), capability versions, and
   evidence lists, then refresh digests with:

   ```bash
   node scripts/check-workboard-capabilities.mjs --repo "$PWD" --refresh-evidence
   ```

8. Regenerate `workboard-adopter-release.json` with:

   ```bash
   node scripts/workboard-adopter.mjs manifest --repo "$PWD" > workboard-adopter-release.json
   ```

9. Run `scripts/check-upstream-sync.mjs` against the intended base ref, run
   `scripts/check-workboard-capabilities.mjs`, run `node --test tests/*.test.mjs`,
   and inspect `git diff --check`.
10. Publish release notes summarizing compatibility, migration impact, and the
    originating public reference without exposing private operator evidence.

The detailed rules and command contract are in
[`docs/upstream-synchronization.md`](docs/upstream-synchronization.md).

## Hardened Merge Gate

For every PR with code changes, run CI on every PR and require server-enforced
checks, branch protection, and non-author QA. Never gate merges on labels or
PR titles. Automated merging may follow only explicit owner authorization.

Doc-only PRs (markdown, strategy docs, onboarding docs, comments) skip independent QA, lint, and full CI gates. They require a semantic review by someone other than the author confirming the doc does what it intends. For documents agents follow (AGENTS.md, CLAUDE.md, skills, prompts, and playbooks), that independent review must also confirm the wording is clear and effective. One review can cover intent, clarity, and effectiveness; these documents do not require the full code gate solely because agents follow them. Any PR with code changes takes the full gate. The exception changes checks, not merge authority: passing the gate makes a PR eligible, and the owner's direct OK is still required to merge.

Server-required checks are not bypassed by this policy. They will still block a
doc-only PR unless configured to pass or skip for doc-only changes without
leaving a required check waiting. That configuration is a later settings change, outside this policy. Apply the
full-gate QA and CI guidance elsewhere in this repository to PRs with code
changes; the doc-only path above is the exception.

## Triage-to-Rule

Regularly triage recurring QA and other defects against named feature-map
surfaces. Convert recurring failures into suitable automated checks, lint rules,
tests, or verification rules, and verify that each safeguard addresses the
observed failure.
