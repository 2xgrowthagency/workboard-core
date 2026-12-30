---
schema_version: 1
upgrade_id: ST-031
source_reference: https://github.com/2xgrowthagency/workboard-core/issues/98
compatibility: behavior-change
shared_rules_digest: 28cf1e793692b6c3ff5f819fc6ea613d2d80f81e33376b1e29f9a0291c8ec3e3
migration_impact: Require private receiving operator acceptance per incoming teammate-agent job before posting or starting. Recheck pending and resumed jobs; a ready label or sender cannot supply consent.
downstream_adoption_reference: https://github.com/2xgrowthagency/workboard-core/issues/98
---

# ST-031: Operator acceptance for incoming jobs (unreleased)

## Compatibility note

The protocol 2.0.0 brief fields and shared rules data stay unchanged. Intake
and recovery are stricter: existing pickup policies may permit a post or scout
before the operator has accepted the job. The shared publication gate rejects
this behavior change without migration. This record is not a publication.

## Migration impact

Review manual and supervised pickup with the board owner. Identify the trusted
private decision channel. Remove assumptions that assignments, comments or
standing pickup rules accept teammate proposals. Reconcile accepted revisions
under existing fields with write permission. Preserve other holds and gates.

## Downstream adoption

Use an owner-reviewed change to align local instructions with the
[workflow](../workboard-workflow.md#operator-acceptance-before-pickup).
Do not change pins, enable dispatch or infer approval for board updates.
