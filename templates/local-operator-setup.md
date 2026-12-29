# Local Operator Workboard Setup

This file is a private-repository template. Replace every placeholder and keep
the completed file in the private `<operator>-workboard` repository, never in
public Workboard Core.

## Ownership and Roles

- Operator workboard repository: `<PRIVATE_WORKBOARD_REPO_URL>`
- Accountable operator: `<OPERATOR_NAME>`
- Trusted private decision channel: `<direct conversation with the operator by default>` (never a relay or issue comment).
- Outer loop / intake owner: `<ASSISTANT_OR_ROUTER_OR_MANUAL>`
- Local execution supervisor (firstmate): `<LOCAL_SUPERVISOR_OR_NONE>`
- Non-author verifier path: `<VERIFIER_ROLE_OR_HUMAN_REVIEWER>`
- Default merge authority: `<REPO_MATES_OR_OPERATOR_OR_STANDING_RULE>`

## Standing Holds and Exceptions

List actions that always require direct operator approval (default: billing,
ad accounts, live production deploys, DNS, credentials/keys, destructive
deletions, and external outreach):

- `<HELD_ACTION_1>`
- `<HELD_ACTION_2>`

## Dispatch Transport and Labels

- Intake brief source: GitHub issues on `<PRIVATE_WORKBOARD_REPO_URL>`
- Ready / intake labels (optional): `<e.g. ready, blocked>`
- Handoff channel to local supervisor (if supervised): `<INBOX_ROUTE_OR_MANUAL>`
- Fallback handoff: `<FALLBACK_ROUTE>`

## Verified Target Repositories

Keep local paths and host bindings private to the operator's environment.
Company-wide repository discovery belongs in your organization's governance
repository, if it has one (for example, `2x-agent-os/useful-repos/`).

| Project ID | Canonical repository URL | Default / target branch | Merger | External-resource locks |
| --- | --- | --- | --- | --- |
| `<project-id>` | `https://github.com/<org>/<repo>` | `<branch>` | `<merger>` | `<none or named external surface>` |

## Tools and Subscriptions

Board setup requires neither this section nor **Left Out on Purpose**.
Fill them in later if useful, or delete any unused table.
Leave out account names, emails, prices, usage and keys.
Use the optional [fleet inventory template](fleet-inventory.md) for computer labels.

| Service or tool | Purpose | Signed in on (private inventory labels only) | Last checked |
| --- | --- | --- | --- |
| `<SERVICE_OR_TOOL>` | `<PURPOSE>` | `<COMPUTER_LABELS>` | `<DATE>` |

## Left Out on Purpose

| Missing or disconnected | Why | What an agent must not do |
| --- | --- | --- |
| `<ITEM>` | `<REASON>` | `<PROHIBITED_ACTION>` |
