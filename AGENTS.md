# Workboard Core project instructions

## Purpose

Workboard Core is the public-safe, adopter-neutral task-handling protocol layer
in the three-layer stack: `2x-agent-os` owns company governance, shared skills,
repository directory, policies, and model routing; `workboard-core` owns
portable task handling; each `<operator>-workboard` owns its live GitHub-issue
briefs, private bindings, and runtime state.

## Setting up a workboard

If someone asks to set up or use Workboard, rather than change Core, follow
[docs/agent-setup.md](docs/agent-setup.md) and do not edit this repository.
To write a ticket or brief for an existing board, follow
[docs/skills/create-ticket/SKILL.md](docs/skills/create-ticket/SKILL.md).

## Start here

Read [README.md](README.md), [docs/workboard-workflow.md](docs/workboard-workflow.md),
[STRATEGY.md](STRATEGY.md), and [CONTRIBUTING.md](CONTRIBUTING.md) before
changing protocol documents, templates, schemas, or validators.

## Hard invariants

- Keep Core public-safe and adopter-neutral. Machine paths, account IDs,
  credentials, client data, operator names, and live private state do not belong
  here.
- Keep GitHub-issue briefs as the system of record. Do not re-introduce `/tasks/`
  lane queues, Linear single-writer state engines, or desktop-UI workarounds.
- Preserve clear role boundaries: operator, outer loop/intake, firstmate,
  builder, non-author verifier, and merger.
- Bind verification and merge gates to exact 40-character commit SHAs
  (`NON-AUTHOR QA <full head SHA>: PASS` with verifier named on the next line).
- Preserve exact target locks, external-resource custody boundaries, and
  fail-closed behavior on ambiguity.
- Keep vision, direction, and permitted future changes in `STRATEGY.md`, not in
  `README.md` or normative protocol docs.
- Keep executable checks and tests authoritative over prose.

## Scope and authority

Issue-scoped edits to documentation, templates, schemas, validators, and tests
are allowed on feature branches. Stop before merging, tagging, deleting
branches, rewriting history, touching credentials, or modifying other
repositories unless explicitly authorized.

## Verification

Run the full test suite, capability manifest check, and diff check before
opening or updating a pull request:

```sh
node --test tests/*.test.mjs
node scripts/check-workboard-capabilities.mjs --repo "$PWD"
git diff --check
```

When changing managed files, refresh `workboard-capabilities.json` and
`workboard-adopter-release.json` using the repository's own scripts and inspect
the resulting diff.

## Maintaining this file

Keep this file between 150 and 500 words and useful to almost every session.
Point to canonical docs instead of copying them, prune before appending, and
enforce recurring guarantees with tests or schemas.
