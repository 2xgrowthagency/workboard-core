---
schema_version: 1
upgrade_id: ST-029
source_reference: https://github.com/2xgrowthagency/workboard-core/issues/61
compatibility: backward-compatible
shared_rules_digest: 28cf1e793692b6c3ff5f819fc6ea613d2d80f81e33376b1e29f9a0291c8ec3e3
migration_impact: No automatic enrollment. Enrolled proposal boards must review and refresh the seven trusted updater scripts and set owner and shared_owner_login in private policy after release.
downstream_adoption_reference: https://github.com/2xgrowthagency/workboard-core/issues/61
---

# ST-029: Board-side owner acceptance for update proposals

## Compatibility note

Extends `adopter_readiness` to `2.3.0` within protocol `2.0.0` by adding an
explicit, authenticated board-owner acceptance contract (`scripts/check-owner-acceptance.mjs`)
and integrating it into the board update readiness gate (`scripts/workboard-update.mjs`).
Existing default-off policies, protected-path rules, opt-in writer, custody,
real CI, exact-head non-author QA, named merger and shared-rules contracts are
preserved. No channel entry, live board enrollment or activation is included.

## Migration impact

Existing boards that have not enrolled in proposals need do nothing. Enrolled
proposal boards must perform a separately reviewed refresh of all seven trusted
updater scripts from the same verified promoted release and add `owner` and
`shared_owner_login` to `.workboard-update/policy.json` (defaulting
`shared_owner_login` to `true`, fail-closed). Manual boards can verify owner
acceptance directly on GitHub with `scripts/check-owner-acceptance.mjs`.

## Downstream adoption

Require an authenticated `OWNER ACCEPT <full head SHA>: ACCEPT` decision from
the accountable human owner named in the trusted board base policy, bound to the
board, current base, PR, release commit and full head, for every update and
rollback PR. Require separate out-of-band confirmation whenever a shared login
cannot prove human intent. Stop on missing, forged, stale, revoked or
unprovable consent and report gaps to maintainers.
