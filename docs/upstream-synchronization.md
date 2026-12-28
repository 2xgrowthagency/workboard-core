# Upstream Synchronization

**Who this is for:** people and agents moving an improvement from one workboard into Workboard Core while keeping the shared docs, templates, and checks in step.

Use this gate when an improvement was first proven in a live operator workboard
and is being generalized into Workboard Core. It prevents drift between the
protocol docs, brief template, initialization guide, capability manifest, and
executable tests.

## Required Change Set

Every production-derived upgrade must modify all of these surfaces in the same
change:

1. `docs/workboard-workflow.md` for normative protocol behavior and invariants.
2. `docs/new-workboard-initialization.md` for operator board setup or explicit
   confirmation that initialization steps remain unchanged.
3. `templates/issue-brief.md` for brief fields, receipts, or explicit
   confirmation that the brief template remains sufficient.
4. At least one `tests/*.test.mjs` file for machine-checkable coverage.
5. One changed `docs/releases/*.md` record containing compatibility, migration
   impact, and downstream adoption metadata.
6. A changed `workboard-capabilities.json` whose versions, status, source
   coordinate, evidence lists, and refreshed digests describe the resulting
   checkout truthfully.

Do not make no-op or whitespace-only edits to satisfy the gate. Regenerate
`workboard-adopter-release.json` with
the following command after updating the synchronized surfaces:

```bash
node scripts/workboard-adopter.mjs manifest --repo "$PWD" > workboard-adopter-release.json
```

## Portability Boundary

Generalize operational evidence before committing it. Portable content uses
role and path placeholders rather than a real operator, customer, machine, or
workspace. Newly added lines must not contain:

- a user-specific absolute path or home-directory expansion;
- a saved automation identifier or host-local schedule identity;
- a private person, customer, company, or project value in an identity field;
- passwords, access credentials, private keys, cookies, or token values;
- a dependency on a local database, application index, session file, or
  host-private persistence layout.

## Compatibility And Migration Record

Copy `templates/upstream-sync-record.md` to `docs/releases/<UPGRADE_RECORD>.md`.
The frontmatter is machine checked:

- `schema_version` must be `1`.
- `upgrade_id` must be a stable non-placeholder identifier.
- `source_reference` must be a public HTTPS GitHub issue or release URL.
- `compatibility` must be `backward-compatible`, `behavior-change`, or
  `breaking`.
- `shared_rules_digest` must match the lowercase SHA-256 of the exact
  `templates/shared-rules.json` bytes including the final newline.
- `migration_impact` must state the action or explain why no change is needed.
  The [shared publication gate](shared-rules.md) checks the digest and rejects
  `none`; the historical record parser still accepts older records.
- `downstream_adoption_reference` must exactly equal `source_reference`.

## Validation

Run the dependency-free validator with an explicit local comparison ref:

```bash
node scripts/check-upstream-sync.mjs \
  --repo <WORKBOARD_CORE_ROOT> \
  --base <LOCAL_BASE_REF> \
  --record docs/releases/<UPGRADE_RECORD>.md
```

The validator accepts a fully unstaged change set or a fully staged change set
and rejects mixed staging so the validated content matches the eventual commit.
Every referenced file must be a regular file inside the canonical repository
root; symlinks, escaped paths, directories, and FIFOs fail closed.

`UPSTREAM_SYNC_STATUS=VALID` is required before release. `REJECTED` identifies
a contract violation; `CHECK_FAILED` identifies invalid arguments, repository
identity, Git comparison, or record parsing.
