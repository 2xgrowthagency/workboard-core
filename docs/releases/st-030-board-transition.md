---
schema_version: 1
upgrade_id: ST-030
source_reference: https://github.com/2xgrowthagency/workboard-core/issues/61
compatibility: backward-compatible
shared_rules_digest: 28cf1e793692b6c3ff5f819fc6ea613d2d80f81e33376b1e29f9a0291c8ec3e3
migration_impact: After publication, existing boards need an owner-approved change to follow shared rules. No installed files or permissions change automatically.
downstream_adoption_reference: https://github.com/2xgrowthagency/workboard-core/issues/61
---

# ST-030: Default shared reads for new boards (unreleased)

## Compatibility note

Protocol 2.0.0 and shared reader generation 1 stay unchanged. Adopter readiness
2.4.0 adds read-only transition checks. New starters and full setups follow
published evidence requirements by default, not source merges.

## Migration impact

Keep using the original starter commit or verified full inventory as provenance.
An empty or unverifiable publication allows drafting only on following boards.
No publication, private pilot, writer or activation is included.

## Downstream adoption

At the next authorized visit follow the [transition guide](../board-transition.md).
Verify the base and original files, respect holds, and require fresh owner
acceptance for the exact instruction change or rollback. Review conflicts
privately. Never install a full checkout over a starter.
