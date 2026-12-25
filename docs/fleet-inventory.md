# Fleet inventory practice

An operator can keep a private inventory of the environments available to its
workers. This is an optional operating practice, not another task queue or a
source of deployment authority. GitHub-issue briefs remain the system of record
for task scope, target locks, approvals, and verification.

Copy the [fleet inventory template](../templates/fleet-inventory.md) to
`adopter/fleet-inventory.md` in the private operator workboard. Fill in only
that copy and leave the managed template unchanged.

Keep actual machine identities, connection details, hardware
identifiers, local paths, credentials, commercial terms, and live fleet facts out
of public Core documents and pull requests. Record credential references only in
an approved private secret-management system, never secret values in an inventory.

## Record capabilities, not assumptions

Give each environment a private inventory label and record:

- Its role, such as primary workstation, always-on host, or cloud sandbox, and
  whether it is persistent, shared, or disposable.
- Hardware architecture, processor or chip family, CPU capacity, memory, and any
  accelerator required by the intended workload.
- Operating-system family and version, plus the version actually observed rather
  than only the version expected by a setup guide.
- Storage capacity and currently available space, including temporary workspace
  needs and whether data survives a restart or environment replacement.
- Installed runtimes and tools with exact observed versions, including relevant
  package managers, container support, and execution constraints.
- Verification date, evidence source, maintainer, and the next review date or
  event that invalidates the record. Mark unavailable facts as unknown.

Prefer direct, read-only inspection of the intended environment to remembered
specifications. Distinguish configured capacity from observed availability and
document any restrictions on access, network use, background execution, or
concurrent workloads. An inventory entry is evidence of capabilities, not
permission to connect to or modify that environment.

## Preflight an installation or deployment

Post the completed comparison, decision and verification on the brief issue;
keep only refreshed environment facts in the inventory.

1. Confirm the issue brief names the exact authorized target and action. Resolve
   ambiguous target selection before inspecting or changing an environment.
2. Read the software's current requirements and record their source and date.
   Include supported architecture and OS, minimum memory, free storage for the
   download and installation plus working data, and supported runtime versions.
3. Compare every requirement with fresh observations from that target. Recheck
   volatile facts such as free storage and available memory immediately before
   the operation; an older inventory is only a starting point.
4. Record a match, mismatch, or unknown for each requirement. A mismatch or
   unknown required capability stops the operation until resolved. Do not infer
   compatibility from a similar machine or silently choose another target.
5. Proceed only within the brief's authority. An upgrade, capacity change, new
   dependency, or different deployment target may need a revised brief or
   approval. Verify the result and update the inventory after an authorized
   change.

Requirements and inventory evidence should be specific enough for another worker
to repeat the comparison. A runtime being installed does not prove that its
version is supported; enough total disk capacity does not prove that sufficient
free space is available. A sandbox that can run a build does not necessarily
support a persistent service.

## Maintain the inventory

Assign a maintainer and a review interval appropriate to each environment's rate
of change. Review after OS or runtime upgrades, hardware changes, storage changes,
access-policy changes, and sandbox recreation. Retire unavailable environments
instead of leaving them selectable as current targets.

Preserve the verification date and evidence source when reusing an observation;
do not relabel old evidence as a fresh check. Record new observations separately
when the environment changes. Before sharing any inventory excerpt, replace real
facts with explicitly synthetic examples and review the entire excerpt for
private identifiers and operational details.
