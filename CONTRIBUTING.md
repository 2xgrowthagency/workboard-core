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
  `workboard-core`. An agent skill belongs in `docs/skills/` only when it
  applies those contracts on any board, without a company's rules or tools.
- Put product intent, direction, and permitted future changes in
  [`STRATEGY.md`](STRATEGY.md), not in `README.md` or protocol docs.

## Production-Derived Upgrades

An upgrade learned from an operational workboard must be generalized before it
is contributed. Follow [`docs/upstream-synchronization.md`](docs/upstream-synchronization.md)
and validate with `scripts/check-upstream-sync.mjs`.

For significant changes, add a plain-language [changelog entry](docs/CHANGELOG.md)
explaining what changed, why it matters, whether it is available yet, and
what operators need to do, if anything.

A test file that runs Git must import `tests/helpers/git-isolation.mjs`, so that
nobody running the tests is asked for their signing key. To test signing, make a
throwaway key and name it with `git -c`.

Then run the capability check and complete test suite:

```bash
node scripts/check-workboard-capabilities.mjs --repo "$PWD"
node --test tests/*.test.mjs
git diff --check
```
