# Workboard Core

**Who this is for:** anyone, person or agent, new to Workboard Core who wants to learn in a few minutes what the project is and where to go next.

The shared task-handling protocol for coordinating AI agents across repositories:
GitHub-issue briefs as the system of record, clear role boundaries, exact-head
non-author QA receipts, and fail-closed custody rules.

[Changelog](docs/CHANGELOG.md) — major improvements and what operators need to do.

## Set up your own workboard

Point your AI agent at this repository and say "I want to set this up". The
agent asks what to name your workboard, creates it as a private GitHub
repository under your own account or organization, and returns its link.
Agents: follow [docs/agent-setup.md](docs/agent-setup.md). You need no clone,
fork or copy of Core, only a GitHub sign-in allowed to create private
repositories. Quick setup is manual. New boards follow the
[shared checks](docs/shared-rules.md) by default once published. Until then,
draft only. **Already have a board?** [Connect it in place](docs/board-transition.md)
with owner approval, without installing tools or enabling writes.
For supervision or managed file updates, start with the
[full setup guide](docs/new-workboard-initialization.md) instead.

## Create a ticket

Ask your AI agent to "create a ticket" and say what you need done. Agents:
follow the [create-ticket skill](docs/skills/create-ticket/SKILL.md). It drafts
one complete brief for your board, or tells you which decision is missing. It
needs no installation and does not file or start anything on its own.

## How the three layers fit together

| Layer | Repository | Owns |
| --- | --- | --- |
| Company governance (optional) | Your organization's governance repository; 2x Growth Agency uses `2x-agent-os` | Shared skills catalog, repository directory, company policies, model routing, profiles, and bootstrap standards. Boards work without one. |
| Shared task protocol | `workboard-core` (this repo) | Portable task-handling contract: GitHub-issue brief format, six-role handoff boundaries, exact-head QA receipts, target and external-resource custody, fail-closed recovery, and CLI validators. |
| Operator board | `<operator>-workboard` | One operator's live GitHub issues (briefs and receipts), private project and host bindings, standing authority rules, dispatch transport, and local review artifacts. |

Changes to `workboard-core` are public-safe and adopter-neutral so improvements
upgrade every operator's workflow without leaking private state, credentials, or
machine paths. For direction and permitted future changes, see
[STRATEGY.md](STRATEGY.md).

## Requirements

- **Smoke test:** Git, Node.js 22 (tested in CI), a shell, and GitHub access. No
  packages to install and no agent or account setup. The tests make throwaway
  commits and never use your Git signing settings, keys or programs.
- **Operator board:** A private GitHub repository for issue briefs, plus whatever
  human review or local agent supervisor matches the operator's setup. For a
  manual board only, an agent can use [quick setup](docs/agent-setup.md).

## Quick start

Check Git sync, capability manifest integrity, and the validator test suite on a
clean clone. Git preflight fetches `origin/main` and may fast-forward local
`main` when it is clean and behind; these commands do not dispatch a worker or
start a scheduler.

```sh
git clone https://github.com/2xgrowthagency/workboard-core.git &&
  cd workboard-core
```

From the clone root, run:

```sh
node scripts/check-workboard-git-preflight.mjs --repo "$PWD" &&
  node scripts/check-workboard-capabilities.mjs --repo "$PWD" &&
  node --test tests/*.test.mjs
```

Expect `GIT_PREFLIGHT_STATUS=READY` (or `UPDATED` if local `main`
fast-forwarded), `CAPABILITY_MANIFEST_STATUS=VALID`, and a green test run. Stop
at the first error.

Next: read [how Workboard works](docs/workboard-workflow.md), draft a brief with
the [intake guide](docs/intake-guide.md), or set up a private operator board
with the [initialization guide](docs/new-workboard-initialization.md).

## Good at / Not good at

**Good at**

- Coordinating work across shared repositories with GitHub issues as the visible
  system of record instead of chat history.
- Separating intake, local supervision, implementation, non-author verification,
  and merge authority.
- Binding every QA verdict and merge check to an exact 40-character commit SHA.
- Keeping parallel builders off the same target repository or external resource.

**Not good at**

- Quick single-agent questions or edits that need no durable brief or handoff.
- Hosting or running agents—Core is a protocol and CLI validator suite, not a
  service.
- Holding company policies, company skills, repo directories, or model routing
  (those live in an organization's own governance repository, such as
  `2x-agent-os`). Core keeps only skills that apply its own protocol.
- Replacing access control, reviewer judgment, or an accountable human operator.

## Key docs

- [How Workboard works](docs/workboard-workflow.md) — three-layer split,
  GitHub-issue briefs, six roles, exact-head QA, target and external-resource
  custody, fail-closed rules, and operator tailoring seams.
- [Intake guide](docs/intake-guide.md) and
  [issue brief template](templates/issue-brief.md) — writing bounded briefs with
  explicit authority, limits, and receipts. Agents can follow the
  [create-ticket skill](docs/skills/create-ticket/SKILL.md) and its
  [examples](docs/skills/create-ticket/examples.md).
- [Fleet inventory practice](docs/fleet-inventory.md) and
  [inventory template](templates/fleet-inventory.md) — checking a target's hardware,
  operating system, storage, and runtimes before installation or deployment.
- [Exact-head review and QA gate](docs/github-codex-review-gate.md) — binding
  non-author QA (`scripts/check-qa-receipt.mjs`) and optional hosted PR reviews
  to the exact PR head SHA.
- [Set up a private workboard](docs/agent-setup.md) — the name-first flow an
  agent follows when someone says "I want to set this up".
- [Initialize an operator workboard](docs/new-workboard-initialization.md) and
  [team onboarding](docs/team-onboarding.md) — setting up manual or supervised
  operator boards.
- [Known issues and recovery](docs/known-issues-and-recovery.md) — fail-closed
  responses for Git sync, ambiguous authority, stale heads, custody conflicts,
  and missing tools.
- [Adopter readiness](docs/adopter-readiness.md),
  [capability manifest](docs/capability-manifest.md), and
  [upstream synchronization](docs/upstream-synchronization.md) — pinned release
  manifests, production-derived upgrades (`scripts/check-upstream-sync.mjs`),
  [CONTRIBUTING.md](CONTRIBUTING.md), and [RELEASE.md](RELEASE.md).
- [STRATEGY.md](STRATEGY.md) — product intent, vision, and permitted future
  changes.
- [Release records](docs/releases/) — archived `ST-011` through `ST-024`
  records from the retired `/tasks/` and Linear era;
  [ST-025](docs/releases/st-025-current-operating-model.md) for the current
  operating model, [ST-026](docs/releases/st-026-stable-v2-channel.md) for
  read-only release discovery, and
  [ST-027](docs/releases/st-027-board-update-proposals.md) for inactive
  board-local update proposals. See also [ST-028](docs/releases/st-028-shared-rules.md)
  for [shared rules](docs/shared-rules.md) and
  [ST-029](docs/releases/st-029-owner-acceptance.md) for board-side owner
  acceptance, not yet published.

Maintained by [2x Growth Agency](https://github.com/2xgrowthagency). Released
under the [MIT License](LICENSE).
