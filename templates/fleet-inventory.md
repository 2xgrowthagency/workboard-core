# Private fleet inventory

In the private operator workboard, copy this template to `adopter/fleet-inventory.md`.
Fill in only that copy and leave the managed template unchanged.
Follow the [fleet inventory practice](../docs/fleet-inventory.md).
This inventory does not grant installation or deployment authority.

## Environment record

| Field | Value |
| --- | --- |
| Private inventory label | To be assigned privately |
| Role and lifecycle | Workstation, always-on host, or sandbox; persistent or disposable |
| Maintainer | Assigned operator role |
| Hardware | Architecture, chip or CPU family, CPU capacity, memory, required accelerator |
| Operating system | Observed family and exact version |
| Storage | Total capacity, observed free space, temporary-space needs, persistence |
| Runtimes and tools | Exact observed versions and relevant constraints |
| Execution constraints | Sharing, network, background execution, concurrency, access restrictions |
| Verified on | YYYY-MM-DD |
| Evidence source | Private read-only observation reference; no credentials |
| Next review | YYYY-MM-DD and invalidating events |
| Status | Current, needs verification, or retired |

Do not include secret values. Keep connection details and hardware identifiers in
their approved private systems. Mark unobserved values as unknown.

## Installation or deployment preflight

Post the completed comparison, decision and verification on the brief issue;
keep only refreshed environment facts in the inventory.

- Issue brief and exact authorized target: pending
- Intended software, version, and action: pending
- Requirements source and date checked: pending
- Target observations and date checked: pending

| Required capability | Requirement | Observed on target | Result |
| --- | --- | --- | --- |
| Architecture and hardware | Pending | Unknown | Unknown |
| Operating system | Pending | Unknown | Unknown |
| Available memory | Pending | Unknown | Unknown |
| Free and temporary storage | Pending | Unknown | Unknown |
| Runtime and tool versions | Pending | Unknown | Unknown |
| Persistence and execution constraints | Pending | Unknown | Unknown |

- Decision: stop until every required capability is confirmed compatible.
- Mismatches, unknowns, and authorized resolution: pending
- Post-change verification and inventory update: pending

## Synthetic examples only

The following records are invented illustrations, not a live fleet, deployment
recommendations, or evidence about any operator's environments. Their dates are
example verification dates, not claims of an inspection. Software requirements
still need to be checked for the intended operation.

| Field | Primary workstation | Always-on host | Cloud sandbox |
| --- | --- | --- | --- |
| Lifecycle | Persistent; interactive work takes priority | Persistent; shared service workload | Disposable; no persistence assumed |
| Hardware | Example ARM64 chip, 8 CPU cores, 16 GiB memory | Example x86-64 CPU, 4 cores, 8 GiB memory | Example x86-64 allocation, 2 vCPUs, 4 GiB memory |
| Operating system | Example macOS 15.7 | Example Ubuntu 24.04.3 LTS | Example Debian 12.12 |
| Storage | Example 512 GiB total; 120 GiB free | Example 256 GiB total; 80 GiB free | Example 20 GiB workspace; 12 GiB free |
| Runtime observations | Example Node.js 22.12.0 and Git 2.47.1 | Example Python 3.12.3 and Git 2.43.0 | Example Node.js 22.12.0 and Python 3.11.2 |
| Constraints | Avoid disrupting interactive work | Confirm service ownership before changes | Confirm lifetime, networking, and background-process support |
| Example verified on | 2026-12-11 | 2026-12-11 | 2026-12-11 |
| Example evidence | Synthetic workstation observation | Synthetic host observation | Synthetic allocation observation |
| Example maintainer | Workstation maintainer role | Service maintainer role | Sandbox task owner role |
| Example next review | 2027-01-11 or after an upgrade | 2027-01-11 or after a service or OS change | Before reuse and after every recreation |

## Maintenance log

| Date | Environment label | Change or review | Evidence | Next action |
| --- | --- | --- | --- | --- |
| YYYY-MM-DD | Private label | Record what changed or was rechecked | Private reference | Review date or unresolved requirement |

Recheck free storage and available resources immediately before each operation.
Retain original observation dates when reusing evidence. Mark stale records as
needs verification and unavailable environments as retired.
