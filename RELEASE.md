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

## Stable v2 channel publication

The [channel procedure](docs/stable-v2-channel.md) is a separate reviewed change
after a payload is merged and tested. The index is initially empty; do not
promote this implementation implicitly. Validate the entire append-only history
and exact already-merged payload with:

```sh
node scripts/workboard-channel.mjs publication --core "$PWD" \
  --candidate "$(git rev-parse HEAD)"
```

Use a complete canonical-origin object cache. Test the read-only reader and
historical migration report on disposable repositories. Compare regenerated
inventory byte-for-byte; the channel index must remain excluded. Review every
intervening compatibility record, withdrawal, file hash, mode and capability
evidence digest. Publication requires fresh exact-head non-author QA and green
checks under the named merger; this command performs no publication itself.
