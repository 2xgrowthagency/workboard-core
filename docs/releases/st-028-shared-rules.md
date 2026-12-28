---
schema_version: 1
upgrade_id: ST-028
source_reference: https://github.com/2xgrowthagency/workboard-core/issues/61
compatibility: backward-compatible
shared_rules_digest: 28cf1e793692b6c3ff5f819fc6ea613d2d80f81e33376b1e29f9a0291c8ec3e3
migration_impact: No automatic adoption. Shared checks need separate protected publication, trusted readers or manual GitHub review, and private receipts. Keep local holds and file pins.
downstream_adoption_reference: https://github.com/2xgrowthagency/workboard-core/issues/61
---

# ST-028: Shared rules, unreleased

## Compatibility note

Adds a separate shared evidence capability to the existing 2.0.0 protocol.
The stable schema, private file proposal policy and board setup are unchanged.
No channel entry, enrollment, credential, workflow or activation is included.

## Migration impact

Follow the [publication and reader checks](../shared-rules.md). Prepare reader
support before any new rule type. No reader retirement is scheduled. Withhold
release until protected promotion and live host evidence have separate approval.

## Downstream adoption

Use the public adoption contract above. Keep trusted tooling and checkpoints
outside candidate control. A withdrawal stops affected work. Recheck private
receipts after a reviewed correction; repair files and pin separately under
owner authority. Do not silently fall back to a previous release.
