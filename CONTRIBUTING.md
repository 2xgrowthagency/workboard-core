# Contributing

Keep changes portable, reviewable, and adopter-neutral so improvements to
Workboard Core upgrade every operator's workflow without leaking private state.
Do not assume a contributor uses a fork, a particular remote name, or a specific
checkout location.

## Where changes belong

- Put company policies, shared skills, repository directories, and model routing
  in `2x-agent-os`.
- Put operator-specific briefs, project paths, standing approvals, and private
  runtime state in `<operator>-workboard`.
- Put portable task-handling contracts, brief templates, and CLI validators in
  `workboard-core`.
- Put product intent, direction, and permitted future changes in
  [`STRATEGY.md`](STRATEGY.md), not in `README.md` or protocol docs.

## Production-Derived Upgrades

An upgrade learned from an operational workboard must be generalized before it
is contributed. Follow [`docs/upstream-synchronization.md`](docs/upstream-synchronization.md)
and update these surfaces in one change:

- `docs/workboard-workflow.md`;
- `docs/new-workboard-initialization.md`;
- `templates/issue-brief.md`;
- focused tests under `tests/`;
- for significant changes, a plain-language [changelog entry](docs/CHANGELOG.md)
  explaining what changed, why it matters, whether it is available yet, and
  what operators need to do, if anything;
- one compatibility and migration record under `docs/releases/`;
- `workboard-capabilities.json`, with status/version/evidence reconciled and
  evidence digests explicitly refreshed after review; and
- `workboard-adopter-release.json`, regenerated with
  `node scripts/workboard-adopter.mjs manifest --repo "$PWD"`.

The release record must link the originating public Core issue or release. A
customized operator workboard uses that same public reference as its downstream
adoption backlink; fork ancestry is not required.

Run the synchronization validator from any clone root with an explicit local
base ref and record path:

```bash
node scripts/check-upstream-sync.mjs \
  --repo <WORKBOARD_CORE_ROOT> \
  --base <LOCAL_BASE_REF> \
  --record docs/releases/<UPGRADE_RECORD>.md
```

Then run the capability check and complete test suite:

```bash
node scripts/check-workboard-capabilities.mjs --repo <WORKBOARD_CORE_ROOT>
node --test tests/*.test.mjs
git diff --check
```

The validator fails closed when a required surface is missing, release metadata
is incomplete, or newly added portable text contains host-specific paths,
automation identifiers, private identity fields, credential material, or local
database/session assumptions. Stage all files or leave all files unstaged; mixed
or partial staging is rejected so validation matches the eventual commit.
