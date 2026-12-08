---
schema_version: 1
upgrade_id: ST-025
source_reference: https://github.com/2xgrowthagency/workboard-core/issues/57
compatibility: breaking
migration_impact: Retire v1 /tasks/, packet, Linear, and Codex Desktop surfaces; adopt GitHub-issue briefs, six-role handoffs, and exact-head QA receipts.
downstream_adoption_reference: https://github.com/2xgrowthagency/workboard-core/issues/57
---

# ST-025: Current operating model (GitHub-issue briefs and three-layer split)

## Compatibility Note

Protocol `2.0.0` is a **breaking** realignment of Workboard Core to the live
operating model:

1. **Three-layer ownership split:** `2x-agent-os` owns company governance,
   shared skills, repository directory, company policies, and model routing;
   `workboard-core` owns portable task handling; each `<operator>-workboard`
   owns its live GitHub-issue briefs, private bindings, and runtime state.
2. **GitHub-issue briefs as system of record:** File-based `/tasks/` lanes and
   the 140-field `templates/task-packet.md` contract are retired and removed in
   favor of concise GitHub-issue briefs (`templates/issue-brief.md`).
3. **Six roles and exact-head QA receipts:** The protocol defines operator,
   outer loop/intake, firstmate, builder, non-author verifier, and merger
   boundaries, plus `scripts/check-qa-receipt.mjs` to machine-verify
   `NON-AUTHOR QA <40-char head SHA>: PASS|FAIL|BLOCKED` lines with verifier
   identity on the next line.
4. **Retired v1 machinery removed (with three temporary compatibility shims):**
   Codex Desktop task-finalization/closeout/creation-recovery helpers, legacy
   packet/queue/promotion/callback validators, `ORCHESTRATOR.md`,
   `projects.example.yaml`, `skills/workboard-orchestrator/SKILL.md`, and
   `tasks/` lanes are removed from `main` (preserved in Git history). Three
   v1.5.0 files (`scripts/linear-single-writer.mjs`,
   `tests/linear-single-writer.test.mjs`, and
   `skills/workboard-control-cycle/SKILL.md`) remain temporarily byte-identical
   to v1.5.0 solely so legacy downstream CI sync jobs fetching them from `main`
   continue to pass; they are excluded from `workboard-capabilities.json` and
   `workboard-adopter-release.json` and are scheduled for removal once those
   downstream sync jobs migrate or retire.
5. **Preserved and migrated machinery:** `scripts/check-workboard-git-preflight.mjs`
   and `scripts/check-workboard-target-lock.mjs` remain intact;
   `scripts/check-workboard-capabilities.mjs`, `scripts/workboard-adopter.mjs`,
   and `scripts/check-upstream-sync.mjs` are migrated to the `2.0.0` surfaces.

## Migration Impact

- Operator workboards already using GitHub-issue briefs need no queue migration;
  adopt `templates/issue-brief.md` and `scripts/check-qa-receipt.mjs` as needed.
- Legacy downstream CI sync jobs fetching `scripts/linear-single-writer.mjs`,
  `tests/linear-single-writer.test.mjs`, and
  `skills/workboard-control-cycle/SKILL.md` from `main` remain unbroken during
  the transition window; migrate or retire those sync workflows so the three
  legacy compatibility shims can be removed in a follow-up cleanup.
- Historical release notes `ST-011` through `ST-024` remain under
  `docs/releases/` marked as historical records of the retired v1 era.
