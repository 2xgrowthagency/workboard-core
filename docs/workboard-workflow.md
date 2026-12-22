# How Workboard works

**Who this is for:** anyone, person or agent, who wants to understand each role and each step a task takes through Workboard, from request to merged change.

Workboard Core defines the shared task-handling protocol across operator
workboards. It sits in the middle of a three-layer architecture:

1. **Company governance (optional):** an organization's own governance
   repository owns shared skills, the repository directory, company policies,
   profiles, model routing, and repository bootstrap standards. 2x Growth
   Agency uses `2x-agent-os`; a board works without one.
2. **`workboard-core` (this repository):** owns portable task handling—how
   work is briefed in GitHub issues, handed across roles, isolated by target
   and external-resource custody, verified at exact commit heads, and merged
   under explicit authority.
3. **`<operator>-workboard` (per-operator board):** owns one operator's live
   GitHub issues (briefs and receipts), private project and host bindings,
   standing authority rules, dispatch transport, and local review artifacts.

## GitHub-issue briefs as the system of record

Each durable piece of work lives as a **GitHub issue on the operator's
workboard repository** (the brief), linking by absolute URL to any target
repository, target issue, or pull request.

- **Target-repo GitHub issues** hold repository-native product scope and
  technical acceptance criteria.
- **Operator workboard GitHub issues** hold the execution brief (`BRIEF ID`,
  `Source`, `Kind`, `Target`, `Merger`, `Authority`, `Job`, `Limits`, and
  `Receipt`), plus status updates and completion receipts as comments.
- **No `/tasks/` file queue:** File-based lane folders (`tasks/ready/`,
  `tasks/claimed/`, etc.) and 140-field task packets are retired.
- **Linear is not the Core default:** Workboard Core does not depend on Linear
  as a source of truth. Any legacy or optional Linear coordination stays
  strictly inside an individual operator board that still chooses to maintain
  it; Core never dual-writes or requires a Linear adapter.

Use [`templates/issue-brief.md`](../templates/issue-brief.md) and the
[intake guide](intake-guide.md) when drafting briefs.

### Brief kinds

- **`ship`:** produces a bounded repository change on an isolated branch and
  worktree, opened as a pull request with test receipts and (when required)
  exact-head non-author QA.
- **`scout`:** read-only investigation, diagnosis, plan, audit, or QA job. A
  scout writes no code, opens no PR, and never merges. Report-only scouts with
  no target PR set `Merger: NONE`; QA-only scouts reviewing an existing target
  PR may name that target PR's `Merger` separately so merge handoff after QA
  `PASS` stays explicit without conflating read-only execution with target-PR
  merge authority.
- **`queue`:** an ordered pointer list of linked briefs. Each linked brief keeps
  its own scope, limits, and merger.

## The six roles

These are responsibility boundaries, not vendor or model bindings. Keep each
role separated so no agent self-authorizes or self-certifies its own work.

```mermaid
flowchart LR
    OP["Operator<br/>human accountability & approvals"]
    OL["Outer loop / intake<br/>context, prioritization & briefs"]
    FM["Firstmate<br/>local execution supervisor"]
    BL["Builder<br/>isolated ship or scout worker"]
    QA["Non-author verifier<br/>read-only exact-head QA"]
    MG["Merger<br/>named merge authority"]

    OP -->|"intent & decisions"| OL
    OL -->|"GitHub-issue brief"| FM
    FM -->|"custody check & dispatch"| BL
    BL -->|"PR + full head SHA + test receipts"| FM
    FM -->|"exact-head QA request"| QA
    QA -->|"NON-AUTHOR QA &lt;sha&gt;: PASS / FAIL / BLOCKED"| MG
    QA -.->|"FAIL: rework to builder"| FM
    QA -.->|"BLOCKED: missing decision/tool"| OL
    MG -->|"merge after green checks + QA PASS"| DONE["Merged & receipt posted"]
    FM -->|"status & receipts"| OL
    OL -->|"consolidated status & escalations"| OP
```

| Role | Owns | Must not do |
| --- | --- | --- |
| **Operator** | Business intent, standing authority rules, and explicit approval for held exceptions (billing, ads, live production/DNS, credentials/keys, destructive deletions). | Hidden informal approvals assumed without a record. |
| **Outer loop / intake** | Business context, prioritization, writing bounded GitHub-issue briefs that preserve original intent, consolidating status, and escalating operator decisions. | Dispatching local builders directly across the supervisor boundary or inventing operator approval. |
| **Firstmate (local execution supervisor)** | Reading briefs, enforcing target and external-resource custody, dispatching bounded builder or scout workers (or second mates), supervising progress, collecting proof, and posting receipts back to the brief issue. | Editing project repositories directly outside explicit operator approval, self-certifying QA, or merging unless explicitly named as `Merger`. |
| **Builder** | Executing one bounded `ship` or `scout` job in an isolated worktree/branch on one target repository, running focused tests, opening a PR, and reporting PR URL, full 40-character head SHA, and test results. | Self-certifying non-author QA, merging its own PR, or expanding scope past the brief. |
| **Non-author verifier** | Independently inspecting the exact PR head commit (read-only on product code), verifying tests/behavior against the brief, and posting the exact-head QA verdict on the PR and brief. | Editing the builder's branch, reusing a verdict from an older head SHA, or verifying its own authored work. |
| **Merger** | Checking that CI is green, exact-head non-author QA is `PASS` (when required), explicit authority exists, and no held exception is triggered, then merging into the authorized base branch. | Merging on a red check, merging on a stale QA head, or bypassing held-exception operator approval. |

## Exact-head QA receipts

Every independent verification and merge decision binds to the exact
40-character lowercase Git commit SHA of the PR head.

The verifier posts on the pull request (and links on the brief issue):

```text
NON-AUTHOR QA <full 40-char lowercase head SHA>: PASS
Verifier: <verifier identity>
```

Use `FAIL` (with concrete findings) or `BLOCKED` (with exact missing input or
capability) in place of `PASS` when verification cannot pass. The validator
strips the `Verifier:` label (and also accepts an unlabeled verifier identity on
the second line) before comparing verifier against author.

- Any new commit pushed to the PR branch invalidates all earlier QA verdicts
  and hosted-review clearances. Re-run non-author QA at the new head before
  merge.
- Validate receipt lines mechanically with:

```bash
node scripts/check-qa-receipt.mjs \
  --receipt-file <RECEIPT_FILE> \
  --expected-head <FULL_40_CHAR_SHA> \
  --author <BUILDER_IDENTITY> \
  --expected-verdict PASS
```

See the [exact-head review and QA gate](github-codex-review-gate.md) for full
rework, hosted-review triage, and merge-readiness rules.

## Target and external-resource custody

Parallel builders must never collide on the same target or shared external
system.

- **Repository target custody:** Enforce one active builder or active QA lock
  per exact `(target_project_id, target_path)` tuple before dispatch. Check
  candidate targets with:

```bash
node scripts/check-workboard-target-lock.mjs \
  --target-project-id <PROJECT_ID> \
  --target-path <TARGET_PATH> \
  --claimed-locks <CLAIMED_LOCKS> \
  --qa-active-locks <QA_ACTIVE_LOCKS>
```

  Malformed lock input fails closed (`TARGET_LOCK_STATUS=CHECK_FAILED`).
- **External-resource custody:** Git worktrees isolate files, not external
  systems. Ad accounts, billing dashboards, live storefronts, DNS, cloud
  deployments, credentials, and shared browser sessions require explicit
  external-resource locks and operator approval whenever mutated.
- **Same-repo parallelism:** Running two writers against the same repository
  requires an explicit non-overlapping scope and merge-order contract in the
  brief; otherwise serialize them.

## Fail-closed on ambiguity

When required facts, authority, or checkout state are uncertain, stop and
report the exact blocker rather than guessing:

- **Missing or ambiguous target:** Unknown repository, branch, or local path
  stops dispatch; never route to a guessed folder or fallback repo.
- **Missing or conflicting authority:** Unclear `Merger`, missing operator
  approval on a held exception (billing, ads, live production, DNS, credentials,
  destructive deletions), or an unverified claim of operator approval stops
  execution.
- **Stale or mismatched head:** A QA receipt whose SHA does not match the
  current PR head, an abbreviated SHA, or a verifier matching the author fails
  closed.
- **Unsafe checkout state:** Dirty, conflicted, non-`main`, ahead, or diverged
  control checkouts fail Git preflight before any work proceeds.

See [known issues and recovery](known-issues-and-recovery.md) for structured
recovery playbooks.

## Root Git synchronization preflight

Before reading or updating a local checkout of a control or Core repository on
`main`, run the dependency-free Git preflight gate:

```bash
node scripts/check-workboard-git-preflight.mjs --repo "$PWD"
```

Do not replace this gate with generic pull commands.

- **Fail-closed states:** Preflight stops (`GIT_PREFLIGHT_STATUS=STOP`) on
  dirty, conflicted, non-`main`, ahead, diverged, fetch/auth/network failure,
  or failed fast-forward states.
- **Continue only on `GIT_PREFLIGHT_STATUS=READY` or `GIT_PREFLIGHT_STATUS=UPDATED`.**
  Preflight revalidates branch, conflicts, exact `HEAD` and `FETCH_HEAD`, and
  full tracked/untracked status immediately before success.
- **Exact canonical repository root:** Preflight resolves the requested path
  and compares it against `git rev-parse --show-toplevel` to require exact
  equality. Symlink and `..` aliases are accepted; nested directories are
  rejected (`REASON=repo_path_not_top_level`).
- **Cooperative lock:** Preflight creates
  `<git-common-dir>/workboard-root-preflight.lock/` atomically. Atomic
  directory creation makes one compliant root the owner; locks have no
  automatic expiry. Preserve `owner.json` evidence before any manual stale-lock
  recovery. The lock cannot stop an uncooperative external writer after the
  final observation, and it does not provide compare-and-swap for the checkout,
  so single-writer discipline remains required.
- **Signal handling:** The first `SIGHUP`, `SIGINT`, or `SIGTERM` is latched,
  terminates its process group, drains pending signal delivery after child
  exit, emits `STOP REASON=INTERRUPTED SIGNAL=<signal>`, must never emit
  `READY` or `UPDATED`, removes only its owned cooperative lock, and exits
  nonzero.

## Operator tailoring seams

Workboard Core stays adopter-neutral. Every `<operator>-workboard` customizes
its own private layer across explicit seams:

| Seam | Owned by `<operator>-workboard` | Owned by `workboard-core` |
| --- | --- | --- |
| Live work records | GitHub issues (briefs, labels, comments, receipts). | Concise brief schema (`templates/issue-brief.md`) and intake rules. |
| Operator identity & approvals | Accountable operator, standing merge rules, held-exception overrides. | Six-role responsibility boundaries and fail-closed default holds. |
| Project & host bindings | Private `projects.yaml` / local checkout paths / host setup (`templates/local-operator-setup.md`). | Target-lock validator (`scripts/check-workboard-target-lock.mjs`). |
| Dispatch transport | Manual GitHub issues, T3 inbox thread, `fm-inbox`, hosted board, or local supervisor loop. | Transport-neutral brief and receipt handoff contract. |
| Repo strategy & instructions | Private `AGENTS.md` and `STRATEGY.md`. | Core's own `AGENTS.md` and `STRATEGY.md` (not overwritten on adopters). |
| Company skills & policies | Consumed from the organization's governance repository, if any, such as `2x-agent-os` (not copied into Core). | Referenced only; never duplicated in Core. |

## Repository layout

```text
README.md                                 # overview, three-layer map, smoke commands
STRATEGY.md                               # product intent, vision, permitted future changes
AGENTS.md                                 # project instructions for this repo
CONTRIBUTING.md                           # contribution and upstream-sync rules
RELEASE.md                                # release checklist
workboard-capabilities.json               # machine-readable capability manifest (v2.0.0)
workboard-adopter-release.json            # pinned adopter release file inventory and hashes
schemas/
  workboard-capabilities.schema.json      # JSON Schema for capability manifest
docs/
  workboard-workflow.md                   # live operating model and protocol (this file)
  intake-guide.md                         # writing bounded GitHub-issue briefs
  github-codex-review-gate.md             # exact-head non-author QA and review gate
  new-workboard-initialization.md         # setting up a private operator workboard
  team-onboarding.md                      # onboarding manual and supervised operators
  known-issues-and-recovery.md            # fail-closed failure and recovery playbooks
  adopter-readiness.md                    # pinned Core release checks and patch plans
  capability-manifest.md                  # capability manifest versioning and digests
  upstream-synchronization.md             # production-derived upgrade validation gate
  releases/                               # ST-025 (live) and historical ST-011..ST-024
scripts/
  check-qa-receipt.mjs                    # exact-head non-author QA receipt validator
  check-workboard-git-preflight.mjs       # fail-closed root Git sync and lock gate
  check-workboard-target-lock.mjs         # exact target custody tuple lock check
  check-workboard-capabilities.mjs        # capability manifest and digest validator
  check-upstream-sync.mjs                 # production-derived upgrade validator
  workboard-adopter.mjs                   # read-only adopter conformance and patch planner
templates/
  issue-brief.md                          # GitHub-issue brief template
  adopter-readiness.json                  # operator readiness declaration template
  local-operator-setup.md                 # private operator tailoring record
  workboard-initialization-record.md      # private initialization and smoke proof record
  upstream-sync-record.md                 # release compatibility and migration record
tests/                                    # Node.js built-in test suite
```

## Legacy compatibility shims (not part of protocol 2.0.0)

Three v1.5.0 files remain in this repository byte-identical to their final v1
revision solely so legacy downstream CI sync checks that fetch them directly
from `main` do not break while those adopters migrate or retire:

- `scripts/linear-single-writer.mjs`
- `tests/linear-single-writer.test.mjs`
- `skills/workboard-control-cycle/SKILL.md`

These files are **not** part of protocol `2.0.0`. They are excluded from
`workboard-capabilities.json` and `workboard-adopter-release.json`
(`LEGACY_COMPAT_PATHS` in `scripts/workboard-adopter.mjs`) and are scheduled
for removal once legacy downstream sync workflows migrate or retire.

## Production-derived upgrades

When an improvement is proven in a live operator workboard and generalized into
Workboard Core, follow [upstream synchronization](upstream-synchronization.md)
and validate the change set with `scripts/check-upstream-sync.mjs`.

## Stable v2 discovery

The optional [stable v2 channel](stable-v2-channel.md) is a reviewed, append-only
public index outside the portable inventory. Its read-only reader verifies
canonical origin, immutable payloads, full intervening history and an explicitly
accepted baseline pin before offering a patch. A withdrawal or migration blocks
adoption. Channel decisions never replace independent QA, named merger
authority, board readiness or activation approval.

The optional [board-local proposal template](board-update-proposals.md) remains
inactive in Core. A separately enrolled board may choose notes only or explicitly
opt into manual/weekly compatible proposals. A protected trusted adapter verifies
its baseline, serializes one writer, reconstructs only verified released files
and the pin together, and suppresses open, declined, replayed or unknown results.
Candidate tests run without credentials or host write access; the separate writer
never executes candidate code. Actual successful CI, fresh authenticated
non-author exact-head QA and the named merger remain required. Rollback restores
files and pin together without changing runtime activation.
