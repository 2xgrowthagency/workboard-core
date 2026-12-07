# Strategy

## Vision

DRAFT for author review.

We maintain Workboard Core as the portable task-handling protocol shared across
every operator workboard at 2x Growth Agency. It defines how work is briefed in
GitHub issues, handed across roles, isolated by target and external-resource
custody, verified at exact commit heads by a non-author, and merged under
explicit authority.

It serves operators, outer-loop intake systems, local execution supervisors
(firstmate-style control loops), builders, non-author verifiers, and repository
mergers who want one shared workflow contract that upgrades every operator board
together.

### What done looks like

- Every operator workboard (`<operator>-workboard`) can adopt the same brief
  format, role boundaries, exact-head QA receipt check, and custody rules from
  Workboard Core while keeping its own identity, bindings, and transport
  private.
- Improvements proven in one operator's live workflow can be generalized into
  Workboard Core with focused tests and rolled out to other operator boards
  without manual rewrites or leaking private state.
- Non-engineering operators can run a lightweight GitHub-issue tracking board
  using the same intake and proof language as engineering operators who run a
  full local supervisor and builder fleet.
- Ambiguous briefs, stale commit heads, custody collisions, and held-exception
  changes fail closed before execution or merge.

### Scope

**In scope (and permitted future changes)**

- Task-handling protocol documents and concise brief templates grounded in live
  GitHub-issue workflows.
- Dependency-free CLI validators and tests for live protocol invariants:
  exact-head non-author QA receipts, brief structure checks, target and
  external-resource custody checks, root Git preflight, capability manifests,
  and adopter release proposals.
- Transport-neutral handoff and supervision contracts modeled on local
  firstmate-style execution supervision, including clear tailoring seams for
  each operator workboard.
- Breaking cleanup when a protocol mechanism is retired in practice, paired
  with explicit migration notes and release records.

**Out of scope**

- Shared agent skills, the company repository directory, company-wide policies,
  profiles, and model routing—those belong in `2x-agent-os`.
- Operator-specific GitHub issues, client data, credentials, local paths,
  standing personal overrides, and live runtime state—those belong in each
  private `<operator>-workboard`.
- Hosting or running agents, managing chat bots, or replacing GitHub access
  control and human merge authority.
- Re-introducing file-based `/tasks/` lane queues, 140-field packet templates,
  Linear single-writer engines, or editor/desktop-specific UI workarounds.
