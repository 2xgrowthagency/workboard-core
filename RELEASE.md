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
   `docs/releases/`. Set `shared_rules_digest` to the lowercase SHA-256 of the
   exact `templates/shared-rules.json` bytes, including the final newline.
   Leave older release records intact; do not rewrite history.
4. Declare compatibility as `backward-compatible`, `behavior-change`, or
   `breaking`, and state `migration_impact` explicitly. Describe any action or
   explain why no board change is needed. Shared releases cannot use `none`.
5. Set `downstream_adoption_reference` to the same public Core issue or release
   URL as `source_reference`.
6. Remove non-portable details: host-specific absolute or home paths, saved
   automation identifiers, private operator/client identities, credentials, and
   host-private persistence assumptions.
7. [Turn recurring defects into checks](#turn-recurring-defects-into-checks)
   before refreshing either manifest.
8. Reconcile `workboard-capabilities.json`: update `protocol_version`,
   compatibility classification, `starter_sync` coordinate (kept under its
   schema-1 field name for reader compatibility), capability versions, and
   evidence lists, then refresh digests with:

   ```bash
   node scripts/check-workboard-capabilities.mjs --repo "$PWD" --refresh-evidence
   ```

9. Regenerate `workboard-adopter-release.json` with:

   ```bash
   node scripts/workboard-adopter.mjs manifest --repo "$PWD" > workboard-adopter-release.json
   ```

10. Run `scripts/check-upstream-sync.mjs` against the intended base ref, run
    `scripts/check-workboard-capabilities.mjs`, run `node --test tests/*.test.mjs`,
    and inspect `git diff --check`.
11. Publish release notes summarizing compatibility, migration impact, and the
    originating public reference without exposing private operator evidence.

The detailed rules and command contract are in
[`docs/upstream-synchronization.md`](docs/upstream-synchronization.md).

## Stable v2 channel publication

Follow the [reviewed channel procedure](docs/stable-v2-channel.md#reviewed-promotion-and-withdrawal-maintainers-only)
in a separate change. Test the reader and historical migration report on
disposable repositories before publication. Apply the additional
[shared publication checks](docs/shared-rules.md#maintainers-separate-promotion-only)
for every entry. Hold publication and report any missing proof to maintainers.

## Turn recurring defects into checks

Before refreshing the manifests, group recurring QA and other defects by the
feature and behavior that failed. For each pattern, add or strengthen a test,
lint rule or verification step that catches the failure. Confirm that the
check fails on the known defect and passes on the corrected behavior. Record
both results on the brief issue.
