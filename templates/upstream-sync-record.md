---
schema_version: 1
upgrade_id: <STABLE_UPGRADE_ID>
source_reference: <PUBLIC_STARTER_ISSUE_OR_RELEASE_URL>
compatibility: <backward-compatible|behavior-change|breaking>
shared_rules_digest: <LOWERCASE_SHA256_OF_EXACT_TEMPLATES_SHARED_RULES_JSON_BYTES>
migration_impact: <action-or-reason-no-board-change-is-needed>
downstream_adoption_reference: <SAME_PUBLIC_STARTER_ISSUE_OR_RELEASE_URL>
---

# <Upgrade ID>: <Short Title>

## Compatibility Note

Explain which existing contracts remain valid and any intentional behavior
change.

## Migration Impact

State the action required by customized clones or explain why they need no
change. Do not use `none` for a shared release. Hash `templates/shared-rules.json`
including its final newline for `shared_rules_digest`.

## Downstream Adoption

Keep the `downstream_adoption_reference` link in each customized clone's local
adoption record, issue, pull request, or release note. Fork ancestry is not
required.
