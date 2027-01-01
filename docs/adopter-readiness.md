# Adopter Onboarding and Upgrades

**Who this is for:** people and agents who run a workboard and want to check it and prepare a safe, reviewable adoption of or upgrade to a newer Workboard Core.

Use a pinned Workboard Core commit to inspect conformance or prepare a
reviewable adoption patch for an `<operator>-workboard` repository. Code
conformance and runtime activation are separate decisions. These commands never
access an account, mutate a remote, apply a patch, push, or enable a scheduler.

## Contract and Ownership

`workboard-adopter-release.json` schema 1 declares release/protocol versions,
compatibility (`backward-compatible`, `behavior-change`, or `breaking`),
migrations, portable paths, Git file modes, and SHA-256 hashes. The normative
parser is `scripts/workboard-adopter.mjs`: unknown fields, duplicate keys,
unsupported versions, omitted inventory entries, unsafe paths, symlinks, and
hash mismatches fail closed. Operators verify public Core origin and select its
full 40-character commit SHA; hashes prove bytes, not author identity. Git
executable mode follows the owner-execute bit.

Core owns the listed scripts, schemas, templates, tests, and protocol
documentation. Operator workboards retain `AGENTS.md`, `STRATEGY.md`,
`projects.yaml`, `.env*`, `.local/`, `adopter/`, scheduler state, credentials,
identity, and worker history. Unlisted files are never read. Existing edits to
listed files must match an explicitly pinned previous Core commit or stop for
review. Removed surfaces require explicit migration review; automatic conflict
resolution is forbidden.

Company agent skills, the company repository directory, company policies, and
model routing belong to `2x-agent-os` and are not delivered by Workboard Core
patches. Skills under `docs/skills/` only apply Core's own protocol. They arrive
with the other listed documentation; nothing installs or runs them.

### Removed v1 files

Core once kept three v1 files for older downstream checks:
`scripts/linear-single-writer.mjs`, `tests/linear-single-writer.test.mjs` and
`skills/workboard-control-cycle/SKILL.md`. They are gone. V1 releases delivered
them to boards. Protocol `2.0.0` leaves them out of
`workboard-adopter-release.json`, so a v2 update does not touch a board's own
copies.

- A check that downloads these files from `main` fails with a 404. Fetch them
  from a fixed commit, such as `a7ece478fc33e79a4698a994f61dd4f805237abb`, or
  retire the check.
- Do not run a copy of the engine. `runLinearSingleWriterCycle` releases its
  root lease before callback handling or failed-claim recovery finishes, so two
  controllers can write at once. To repair a copy that must stay, await
  `handleCallback` and `recoverBlocked` before returning.

## Operator Prerequisites

Agents can inspect portable files, prepare patches/proof, and run disposable
tests autonomously. Accountable operators own repository creation/visibility,
GitHub authentication, intake routes, target bindings, merge authority, and
activation. Record these readbacks privately in `<operator>-workboard`:

- Accountable operator and approved private repository ownership/visibility;
  authenticated GitHub actor must match.
- Documented GitHub-issue brief intake path (`templates/issue-brief.md` and
  operator tailoring seams).
- Verified target repository/host bindings for every project the operator board
  may dispatch against.
- Non-author verification path (`NON-AUTHOR QA <sha>: PASS`) and explicit
  `Merger` authority rules plus held-exception boundaries.
- Completed no-write smoke brief and tested rollback plan.
- Disabled-scheduler readback before any recurring dispatch is enabled.

Missing prerequisites leave matching code `PARTIAL_NOT_ACTIVE`. Stop for
operator decisions; never invent credentials, identity, or successful canaries.

## Upgrade an Existing Adopter

Use a clean feature-branch review worktree and one upgrade writer. Stop before
applying on the default branch, to a dirty tree, or where authority/identity
disagrees. Read-only inspection may inspect `main`.

```bash
node scripts/workboard-adopter.mjs check --repo <ADOPTER_REVIEW_ROOT> \
  --core <CORE_ROOT> --core-ref <FULL_CORE_COMMIT>
node scripts/workboard-adopter.mjs plan --repo <ADOPTER_REVIEW_ROOT> \
  --core <CORE_ROOT> --core-ref <FULL_CORE_COMMIT> \
  --previous-core-ref <PREVIOUS_CORE_COMMIT> > <PLAN_JSON>
node scripts/workboard-adopter.mjs plan --repo <ADOPTER_REVIEW_ROOT> \
  --core <CORE_ROOT> --core-ref <FULL_CORE_COMMIT> \
  --previous-core-ref <PREVIOUS_CORE_COMMIT> --format patch > <UPGRADE_PATCH>
```

Missing adopter manifest is `BLOCKED` in check mode. Plan permits first
adoption: absent files may be proposed only when neither the pinned baseline
nor the adopter's valid manifest declares them. A missing previously adopted
path blocks the complete patch even without `--previous-core-ref`; genuinely
new release surfaces remain eligible. Existing files must match the bytes and
Git modes of either the desired release or the pinned previous Core commit.
For supported baselines, `removed_surface_requires_migration:<path>` identifies
retired files for review. ST-024 boards stop earlier with `adopter ownership
boundary mismatch`. Use the [historical migration report](stable-v2-channel.md#historical-v1-migration-not-an-adoption-bypass)
instead of `plan`; preserve local history.

Review blockers, paths, and patch. In the approved feature worktree run
`git apply --check <UPGRADE_PATCH>`, then apply with `git apply`, inspect
`git diff`, and rerun conformance and the full test suite.

## Create a New Adopter

Obtain operator decisions for repository ownership/visibility and roles first.
Until authorized, use only a disposable local Git fixture. Plan against the
empty fixture without a previous ref, review/apply on a feature branch, add
operator-owned `AGENTS.md`, `STRATEGY.md`, and private setup from
[`docs/new-workboard-initialization.md`](new-workboard-initialization.md), and
never copy another operator's private configuration.

## Status and Activation

Status precedence: `BLOCKED` for invalid/missing manifest, conflicting identity
or authority, unsafe scheduler, or invalid inputs; `UPGRADE_REQUIRED` for stale
files; `PARTIAL_NOT_ACTIVE` for matching code without runtime proof; `CURRENT`
for matching code and all declared prerequisites verified. `check` exits 0 only
for `CURRENT`, 1 for stale/partial, 2 for `BLOCKED`. `plan` exits 0 for a valid
proposal, 2 when `BLOCKED`. Patch format refuses blocked plans.

Optional `--readiness <READINESS_JSON>` reads only an explicitly supplied
credential-free declaration based on `templates/adopter-readiness.json`, bound
to the exact `core_commit`. Every JSON report sets `activation_authorized: false`,
including `CURRENT`. Code adoption never silently enables recurring dispatch.

## Rollback and Future Releases

Retain the adopter base and private configuration under local policy. Rollback
is a reviewed revert followed by conformance and smoke checks against the
previous Core SHA. Keep recurring dispatch disabled during unresolved
migration or rollback.

Core maintainers refresh capability evidence first, then regenerate the adopter
manifest:

```bash
node scripts/check-workboard-capabilities.mjs --repo "$PWD" --refresh-evidence
node scripts/workboard-adopter.mjs manifest --repo "$PWD" > workboard-adopter-release.json
```

The manifest excludes itself to avoid recursive hashes; release receipts bind
its digest and commit SHA.

## Optional stable-v2 discovery and v1 migration

Full boards can optionally use [stable v2 discovery](stable-v2-channel.md) and
[board update proposals](board-update-proposals.md).

The dedicated historical migration command explains actual ST-024 ownership
changes and retired surfaces without relaxing the strict v2 parser or deleting
private history. The generic v2 `plan` command cannot parse that v1 ownership
boundary; use the report and a separate reviewed migration, not a parser bypass.
