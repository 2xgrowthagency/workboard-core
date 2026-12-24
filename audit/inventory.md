# Agent-facing text inventory — Workboard Core

**Date:** 2025-12-24  
**Scope:** This repository only. No Cursor rules live in-repo (0 bytes). `CLAUDE.md` is a 72-byte import of `AGENTS.md`.

## Byte totals

| Bucket | Bytes (approx.) |
| --- | ---: |
| Root + strategy + skill | 8,798 |
| `docs/` markdown | 131,255 |
| `templates/` (board + issue brief) | 12,727 |
| **Total inventoried** | **~152,780** |

Condition **B** overlay removes ~42,000 bytes of release/history/channel prose (stubs). Condition **C** reduces agent-facing markdown to ~4,200 bytes plus code/tests.

## File list with classification

Legend: **D** = delete (restates code/types); **E** = enforce then delete; **K** = keep (judgement/concise); **H** = historical (not normative — stub for agents)

| Bytes | Path | Class | Notes |
| ---: | --- | --- | --- |
| 2,672 | AGENTS.md | E/K | Word count, verification commands, setup pointer — partially tested in `tests/new-workboard-initialization.test.mjs`; hard invariants need `check-public-safe` style linter (proposed). |
| 72 | CLAUDE.md | D | Import-only; keep 1 line. |
| 2,765 | STRATEGY.md | K | Vision/direction; must not land in normative protocol tests. |
| 6,196 | README.md | E/K | Entry links tested in `tests/agent-setup.test.mjs`; prose duplicates table in STRATEGY. |
| 2,700 | CONTRIBUTING.md | E | Upstream sync list mirrors `check-upstream-sync.mjs` + CONTRIBUTING tests implied — surface list should be manifest-driven. |
| 3,289 | skills/workboard-control-cycle/SKILL.md | E/K | References missing `workboard-orchestrator` skill in this repo; cycle steps should live in tested scripts or adopter repos. |
| 3,711 | templates/issue-brief.md | E | Brief sections enforced only by template discipline; propose `check-issue-brief-template.mjs`. |
| 16,798 | docs/workboard-workflow.md | E/K | Large; `git-preflight-docs.test.mjs`, `known-issues-recovery-docs.test.mjs`, `github-codex-review-gate.test.mjs` anchor fragments — majority could be E after expanding tests. |
| 12,062 | docs/agent-setup.md | E/K | **`tests/agent-setup.test.mjs` is authoritative** for tokens, links, templates — prose beyond tests is mostly E. |
| 15,555 | docs/board-update-proposals.md | H/E | Behavior in `workboard-update.test.mjs`; agent prose can stub. |
| 9,589 | docs/stable-v2-channel.md | H/E | `workboard-channel.test.mjs` + `channels/stable-v2.json`. |
| 9,792 | docs/known-issues-and-recovery.md | E | Partially covered by recovery tests — expand probes, shorten doc. |
| 7,523 | docs/adopter-readiness.md | E | `adopter-readiness.test.mjs`. |
| 6,386 | docs/github-codex-review-gate.md | E | `github-codex-review-gate.test.mjs`. |
| 7,817 | docs/new-workboard-initialization.md | E | `new-workboard-initialization.test.mjs`. |
| 3,420 | docs/upstream-synchronization.md | E | `upstream-sync.test.mjs`. |
| 3,121 | docs/capability-manifest.md | E | `workboard-capabilities.test.mjs`. |
| 3,408 | docs/intake-guide.md | K/E | Role/kind taxonomy — could be JSON schema for brief front matter. |
| 6,906 | docs/CHANGELOG.md | H | Human release log; agents do not need full text. |
| 4,897 | docs/team-onboarding.md | E | Links tested via agent-setup entry test. |
| 986 | docs/team-setup-prompt.md | K | Short prompt surface. |
| 1,877 | templates/board/AGENTS.md | E | Adopter copy; same neutral rules as Core — template lint. |
| 1,664–3,255 | docs/releases/*.md | H | Historical; `docs/releases/README.md` marks non-normative. |

## Claims → enforcement map (proposed)

| Claim | Existing enforcement | Proposed |
| --- | --- | --- |
| Exact-head QA receipt format | `scripts/check-qa-receipt.mjs`, tests | Link from shorter AGENTS only |
| Git preflight / target lock | `scripts/check-workboard-target-lock.mjs`, tests | Remove duplicated sections from workflow doc |
| Capability manifest digests | `scripts/check-workboard-capabilities.mjs` | Drop manifest prose tables |
| Agent setup token set | `tests/agent-setup.test.mjs` | **Eval task** — trim guide to what tests do not cover (stops, gh commands) |
| Public-safe / adopter-neutral | Partial (initialization tests) | `scripts/check-public-safe-docs.mjs` scanning for paths, `sk-`, emails |
| AGENTS.md 150–500 words | `new-workboard-initialization.test.mjs` | Keep one paragraph in AGENTS |

## Recommended bytes to keep (after enforcement, not applied this pass)

| Bundle | Bytes (est.) |
| --- | ---: |
| **Keep** (root AGENTS + STRATEGY + slim workflow/setup + issue template comments) | ~28,000 |
| **Turn into checks** (remaining protocol prose) | ~95,000 |
| **Delete or historical stub** (changelog, release narratives, duplicate README tables) | ~30,000 |

Safety bullets in AGENTS and issue-brief **Limits** (billing, ads, credentials, deletion) stay as **K** until checks exist — not scored down in eval.