# Stable v2 release channel

New and converted boards follow the channel for [shared evidence](shared-rules.md)
by default. An empty channel permits drafting only. File discovery stays optional
and read-only. It does not enroll boards, create proposals, apply files, merge, publish
a release, dispatch work or authorize activation. Use a reader already trusted
and pinned by the board, never executable code downloaded from a candidate.

## Trust and coordinates

`channels/stable-v2.json` starts empty. It is outside the portable adopter
inventory: publishing a channel entry must not change the payload it identifies.
The schema-1 envelope has exactly `schema_version: 1`,
`repository: https://github.com/2xgrowthagency/workboard-core`,
`channel: stable-v2` and `entries` (an ordered array).

Every entry has `schema_version: 1`, `kind`, `sequence` (one-based, consecutive)
and `previous_entry_sha256` (null for the first entry). Entry digests are SHA-256
of UTF-8 canonical JSON without a trailing newline: recursively sort object
keys, preserve array order, use JSON string/number encoding, omit whitespace.
Duplicate JSON keys, unknown fields and unsupported formats fail closed.

A `release` entry also requires:

| Field | Meaning |
| --- | --- |
| `commit` | Exact lowercase 40-character commit, already merged before the entry's publication |
| `manifest_sha256` | SHA-256 of the exact `workboard-adopter-release.json` bytes, including newline |
| `release` | ST identifier, a label rather than an identity |
| `protocol_version` | Numeric SemVer within 2.x, never decreasing |
| `compatibility` | `backward-compatible`, `behavior-change` or `breaking` |
| `source_reference` | Public canonical Core issue or release URL |
| `migrations` | Nonempty, unique list of `docs/releases/*.md` paths in the inventory |

Every entry's coordinates and manifest digest must match its immutable schema-1
manifest, including entries before the accepted pin and withdrawn entries. The
reader fully validates payloads from the accepted release onward: inventory,
bytes, Git regular-file modes, migration records and capability evidence digests,
without executing payload code. Earlier entries retain their original published
assurance; newer readers do not retroactively impose newly required surfaces or
capabilities on them. Publication fully validates only newly appended payloads.
Every release commit must still strictly advance along reachable history. The
ST label may repeat; commit, manifest digest, sequence and entry digest identify
the release.

A `withdrawal` entry instead requires `target_sequence` (a prior, not previously
withdrawn release), a nonempty `reason` and a canonical public `source_reference`.
Never edit or remove an earlier entry, even to correct a mistake. Append a
withdrawal and, separately, a new reviewed release when appropriate.

## Reader and accepted pin

```sh
node scripts/workboard-channel.mjs read --core <COMPLETE_CORE_OBJECT_CACHE>
node scripts/workboard-channel.mjs read --core <COMPLETE_CORE_OBJECT_CACHE> \
  --repo <CLEAN_ADOPTER_ROOT> --pin <ACCEPTED_PIN_JSON> \
  --readiness <OPTIONAL_READINESS_JSON>
```

The CLI checks the cache's canonical origin and resolves the canonical GitHub
`main` ref exactly once over HTTPS (no redirects). All subsequent channel and
payload reads use immutable commits from the local Git object cache. It never
fetches, changes refs, writes files or runs candidate code. If the resolved
commit is unavailable, refresh the cache separately from the canonical origin
and retry; no fallback to a stale local branch is allowed. Complete history is
required. Replacement objects and ambiguous or divergent ancestry are rejected.

For offline acceptance tests only, the exported functions take a caller-supplied
snapshot. They do not establish origin authenticity; production consumers must
use `trustedSnapshot`, not expose an untrusted snapshot override.

Keep policy privately separate from the updateable accepted pin. The pin has
exactly `schema_version: 1`, canonical `repository`, `channel: stable-v2`,
`sequence`, `entry_sha256`, `commit`, `manifest_sha256` and
`publication_commit` (the trusted snapshot where the accepted entry was read).
Establish it by explicit review against matching baseline bytes and modes; never
guess it from ST or version labels. The reader checks that snapshot's ancestry,
its accepted entry and the unchanged prefix in the current channel history.

Without an accepted pin, notes-only discovery verifies the complete metadata
chain, manifest digests/coordinates and ancestry, but does not fully revalidate
payloads or offer a patch. A caller must not treat those notes as adoption proof.

Channel status is independent of readiness:

- `NO_UPDATE`: empty index or the accepted release is current; no enrollment.
- `ENROLLMENT_REQUIRED`: nonempty index but no reviewed pin; no patch.
- `UPDATE_AVAILABLE`: every intervening release is verified, backward-compatible
  and has no removed surface; the planner supplies a review-only patch and pin.
- `BLOCKED`: invalid/rewritten history, pin, payload or adopter, withdrawal,
  migration, local drift, unsafe readiness or downgrade; the entire patch is
  empty. Treat thrown library errors as blocked too, never as permission.

The accepted payload and all intervening releases are fully checked, including
those between a pin and the latest release. A later compatible label cannot
hide a breaking change or a removal. A withdrawal of the accepted or any pending release blocks adoption
and requires review of existing proposals. No automatic rollback or downgrade
is offered. Dirty adopters stop; clean but locally customized or missing adopted
files stop. Operator-owned files are never included in the patch.

`readiness_status` and `readiness` come from existing strict v2 `check`/`plan`
semantics. Matching files without runtime proof remain `PARTIAL_NOT_ACTIVE`.
Even `CURRENT` always carries `activation_authorized: false`. A channel result
is never runtime authorization. Keep private readiness inputs and reports off
public Core pull requests.

## Reviewed promotion and withdrawal (maintainers only)

The [shared publication gate](shared-rules.md#maintainers-separate-promotion-only)
also applies. An index-only change is insufficient: promote one entry and
both current views together. The file reader retains its own pin and stops
across withdrawals even after a shared correction.

1. Separately select a tested commit already merged into canonical `main`.
   Complete `RELEASE.md`, exact-head independent QA, synchronized surfaces,
   capability validation and inventory comparisons for that payload. A commit
   merely present on a proposed branch is ineligible.
2. Prepare a separate feature-branch addition to the index. Copy coordinates
   from the immutable payload, hash its exact manifest bytes, increment sequence
   and hash the previous entry. Preserve every prior entry verbatim in meaning.
   A migration record and public source must describe the actual compatibility.
3. Validate against the trusted default branch with the complete object cache:

   ```sh
   node scripts/workboard-channel.mjs publication --core "$PWD" \
     --candidate "$(git rev-parse HEAD)"
   ```

   The candidate must descend from the resolved default branch. All payload
   commits must already be reachable from that base and must have been reachable
   before their original index publication. The validator fully checks newly
   appended payloads, while retaining every entry's metadata/digest/coordinate,
   ancestry and downgrade checks. It walks first-parent index history and
   rejects changed prefixes, deletion, gaps or ambiguous history.
   Re-run after base changes. For the initial empty index only, an absent base
   index is accepted as an empty channel.
4. Obtain fresh non-author exact-head QA and green checks on the publication
   change. Only the named, authorized merger may merge it. No tag or GitHub
   release is needed. Payload approval does not approve its promotion.
5. To withdraw, append a withdrawal through the same reviewed publication
   process, with a public explanation. Do not delete, retarget or republish an
   earlier entry. Notify proposal owners to pause and review affected proposals.
   The reader blocks; it never closes or rewrites a private proposal itself.

On regression, pause proposals under board policy, suppress the affected
release and review a revert of both managed files and the pin. Reverify the
previous immutable payload, restored bytes and modes, board tests and a no-write
smoke brief. Preserve the latest observed channel history separately so a
reviewed rollback does not erase a withdrawal. Keep dispatch disabled during
unresolved migration or rollback. Resume only under operator authority.

## Historical v1 migration, not an adoption bypass

```sh
node scripts/workboard-channel.mjs migration --core <COMPLETE_CORE_OBJECT_CACHE> \
  --previous-core-ref <FULL_ST024_COMMIT> --core-ref <FULL_VERIFIED_V2_COMMIT>
```

This separate report recognizes actual ST-024 schema-1/protocol-1.5.0 ownership,
verifies its inventory bytes and modes and compares it with strict v2. It reports
`MIGRATION_REQUIRED`, ownership differences, retired surfaces and ordered review
steps with no patch. Other historical formats stop for an explicit migration
implementation. In real ST-024 history, `tasks/` was adopter-owned; v2 adds
operator-owned `STRATEGY.md` and retires the old lane/Linear surfaces. Preserve
private history; this report never authorizes deletion or private data copying.

The strict v2 manifest parser still rejects v1 ownership. The report lists the
three legacy compatibility shims as preserved only when the target Core commit
still contains them; otherwise they appear as retired surfaces. They are
excluded from v2 inventories either way.
Complete a separate reviewed migration, clean v2 baseline, tests and rollback
before pin enrollment. Notes-only use may remain appropriate indefinitely.
