# Capability Manifest

**Who this is for:** people and agents comparing a workboard with Workboard Core who need to understand the file that lists what this version can do.

`workboard-capabilities.json` is the portable, machine-readable inventory of
the protocol and validator capabilities present in this checkout. It lets an
operator workboard compare inherited behavior without diffing private content.

## Version Rules

- `manifest_schema_version` is an integer. Version `1` readers must reject a
  different schema version rather than guessing at its meaning.
- `protocol_version` and supported capability `version` values use SemVer.
  Backward-compatible additions increment the minor version, compatible fixes
  increment the patch version, and removals or incompatible contract changes
  increment the major version (protocol `2.0.0` retires the v1 `/tasks/` queue,
  Linear single-writer engine, and Codex Desktop workarounds).
- `compatibility.classification` is `backward-compatible`, `behavior-change`,
  or `breaking`.
- A capability is either `supported` with a SemVer version and file plus test
  evidence, or `not_implemented` with a `null` version, no test claim, and a
  repository file that records the gap.
- Readers must ignore unknown capability IDs after validating the declared
  schema version.

The JSON Schema at `schemas/workboard-capabilities.schema.json` supports
generic tooling. `scripts/check-workboard-capabilities.mjs` is normative for
duplicate-key rejection, canonical path containment, symlink rejection,
evidence digests, and source coordinate validation.

## Evidence And Drift

Every capability lists repository-relative contract or implementation files and
focused `tests/*.test.mjs` files. Its `evidence_sha256` hashes each listed path
and exact file content in manifest order. A changed, missing, duplicated,
escaped, symlinked, or nonregular evidence file makes validation fail.

Validate without mutation:

```bash
node scripts/check-workboard-capabilities.mjs --repo <WORKBOARD_ROOT>
```

After deliberately changing capability evidence, refresh digests and inspect
the resulting manifest diff before validation:

```bash
node scripts/check-workboard-capabilities.mjs \
  --repo <WORKBOARD_ROOT> \
  --refresh-evidence
git diff -- workboard-capabilities.json
node scripts/check-workboard-capabilities.mjs --repo <WORKBOARD_ROOT>
```

Digest refresh proves synchronization, not correctness. Reviewers must still
confirm that each status, summary, version, and evidence list matches behavior.

## Source Coordinate (`starter_sync`)

The `starter_sync` object keeps its schema-1 field name for reader
compatibility and records exactly one portable Workboard Core coordinate:

- set `release` (for example, `ST-025`) and leave `commit` `null` when adopting
  a named Core release record; or
- set `commit` to the full lowercase 40-character Core commit SHA and leave
  `release` `null` when adopting an unreleased commit.

The public `source_reference` and repository-relative `adoption_record` make
the coordinate auditable without relying on fork ancestry or remote names.
