---
schema_version: 1
upgrade_id: ST-026
source_reference: https://github.com/2xgrowthagency/workboard-core/issues/61
compatibility: backward-compatible
migration_impact: Optional channel readers require a reviewed v2 baseline pin; v1 boards require a separate reviewed migration. No enrollment or activation occurs.
downstream_adoption_reference: https://github.com/2xgrowthagency/workboard-core/issues/61
---

# ST-026: Read-only stable v2 discovery

## Compatibility note

Adds a separate, initially empty append-only channel and read-only publication,
reader and historical migration checks. Existing schema-1 manifest, check and
plan behavior remains authoritative. Strict v2 ownership and legacy shim bytes
are unchanged. No payload is promoted by this record.

## Migration impact

Existing boards need do nothing. Optional discovery requires a reviewed accepted
v2 pin; every intervening release is verified, and unsafe updates produce no
patch. V1 boards receive an actionable report, not an automatic patch or removal.
Activation and readiness remain independent of channel decisions.

## Downstream adoption

Use the public reference above for any separately reviewed adoption. Promotion,
private proposal workflows, enrollment and pilots require their own review and
authority. This change performs none of them.

Historical channel entries retain their original published assurance. Readers
fully validate the accepted payload and every newer payload; publication checks
fully validate newly appended payloads. Every entry still requires matching
manifest digest/coordinates, chain continuity, ancestry and no downgrade.
