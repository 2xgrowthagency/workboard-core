---
schema_version: 1
upgrade_id: ST-027
source_reference: https://github.com/2xgrowthagency/workboard-core/issues/61
compatibility: backward-compatible
migration_impact: No automatic migration. Optional board-local enrollment requires separate review of a promoted baseline, trusted tooling, policy, custody and rollback; existing boards remain unchanged.
downstream_adoption_reference: https://github.com/2xgrowthagency/workboard-core/issues/61
---

# ST-027: Inactive board-local update proposals

## Compatibility note

Adds a portable inactive workflow, default-off private policy template, trusted
adapter and enrollment/rollback guide. Existing schema-1 manifests and strict v2
reader semantics, including the accepted-pin validation boundary, are unchanged.
No release is promoted, board enrolled, workflow deployed or runtime activated.

## Migration impact

Existing boards need do nothing. Notes-only discovery remains available without
copying executable tooling. Optional proposals require separately reviewed
baseline bytes/modes, one board-local writer, scoped authority, isolated candidate
checks, actual successful CI, authenticated non-author exact-head QA and named
merger. Protected tooling and private instructions are never auto-updated.
V1 boards still need a separate migration; compatibility shims remain excluded.

## Downstream adoption

Use the public reference above for a separate board-owned enrollment review after
a tested payload containing this implementation is separately promoted. Rehearse
with disposable repositories first. The template preserves declines and unknown
results and never force-pushes, merges or authorizes dispatch. Reviewed rollback
restores managed files and pin together, preserving private history and runtime
holds. Core's offline proof does not establish GitHub service or container-host
configuration; a separately authorized consenting-board pilot remains required.
