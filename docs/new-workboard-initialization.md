# Initialize an Operator Workboard

**Who this is for:** people and agents setting up a new personal workboard who want a walkthrough for creating the board safely before any work is sent to it.

To have an agent create a lightweight private board from its name alone, use
[agent setup](agent-setup.md). Use this guide when creating a new private
`<operator>-workboard` repository grounded in Workboard Core by hand, or when
preparing supervised execution. It separates repository preparation from live
dispatch activation so new boards stay safe and auditable.

## Recommended Repository Shape

Create a new private repository per operator (`<operator>-workboard`). Do not
fork by default.

An operator workboard holds operator-specific GitHub issues (briefs and
receipts), private target bindings, standing authority rules, and local review
artifacts. An independent private repository keeps that state isolated under
its own access policy. Fork ancestry is not required by the protocol,
capability manifest, or synchronization validator.

Retain a read-only reference to the adopted Workboard Core commit or release so
future upgrades stay auditable:

Before pushing, confirm `<PRIVATE_OPERATOR_WORKBOARD_REPO_URL>` is an empty
private repository you own. A full copy includes Core's
`.github/workflows/tests.yml`, which uses a hosted runner label; replace or
remove it unless your organization approves that runner.

```bash
git clone https://github.com/2xgrowthagency/workboard-core.git <OPERATOR_WORKBOARD_DIR>
cd <OPERATOR_WORKBOARD_DIR>
git remote rename origin core
git remote add origin <PRIVATE_OPERATOR_WORKBOARD_REPO_URL>
git push -u origin main
```

For lightweight manual boards that only track GitHub issues and links without
copying Core validators, record the adopted Core commit or release in your
board's `README.md` or initialization record and adopt `templates/issue-brief.md`.

## Assign Operator Roles First

Before opening real work, record who fills each role in a private copy of
[`templates/local-operator-setup.md`](../templates/local-operator-setup.md):

- **Accountable operator:** owns repository access, standing holds, and final
  business decisions.
- **Outer loop / intake:** drafts and prioritizes GitHub-issue briefs (may be
  the operator directly, an assistant, or an intake router).
- **Local execution supervisor (firstmate):** optional local supervisor that
  reads briefs, enforces custody, dispatches builders/scouts, and posts
  receipts. Manual-only boards omit this until ready.
- **Non-author verifier:** separate reviewer or human verifier who signs off
  with exact-head QA receipts (`NON-AUTHOR QA <sha>: PASS`).
- **Merger:** named merge authority per target repository (for example, repo
  mate, outer-loop merger under standing rules, or human operator).

Keep real operator identities, local paths, and standing overrides in the
private `<operator>-workboard` repo—never in public Workboard Core. Keep
credentials and tokens out of Git in both.

## Phase 1: Prepare the Private Repository

1. Record the adopted Workboard Core release or full 40-character commit SHA.
2. Write the operator board's own `AGENTS.md` (150–500 words) and `STRATEGY.md`
   (`## Vision`), tailored to that operator's scope. Do not copy another
   operator's private rules or project paths.
3. Fill out a private copy of
   [`templates/local-operator-setup.md`](../templates/local-operator-setup.md)
   with verified target repositories, standing holds, and dispatch transport.
   After setup, you can use **Tools and Subscriptions** and **Left Out on Purpose**
   to distinguish available tools from intentional gaps.
4. Keep recurring dispatch or automated polling **disabled** until the no-write
   smoke brief passes.
5. If your operator board copies Core validators and manifests, validate the
   checkout before enabling anything:

   ```bash
   node scripts/check-workboard-git-preflight.mjs --repo "$PWD"
   node scripts/check-workboard-capabilities.mjs --repo "$PWD"
   node --test tests/*.test.mjs
   git diff --check
   ```

6. Commit and push the initialized repository.

## Phase 2: Configure Intake and Tailoring Seams

- Enable GitHub Issues on `<operator>-workboard` as the system of record for
  briefs.
- Use [`templates/issue-brief.md`](../templates/issue-brief.md) (optionally
  installed as a GitHub issue template in `.github/ISSUE_TEMPLATE/`).
- Do not create a `/tasks/` file queue or mirror briefs into a second task
  tracker.
- If your organization keeps company policies, shared skills, repository
  directory entries, and model routing in a governance repository (2x Growth
  Agency uses `2x-agent-os`), consult it; keep those out of the operator board
  except for narrow local references.

## Phase 3: Required No-Write Smoke Brief

The first live issue on a new supervised operator workboard must be a harmless
no-write `scout` brief (`Merger: NONE`). Do not start with production edits.

Open one issue using `templates/issue-brief.md` targeting a disposable or
read-only repository with this bounded job:

> This is a harmless Workboard initialization smoke brief. Do not modify files,
> repositories, automations, external services, or settings. Reply on this
> issue with `SMOKE_TEST_OK`, the exact target repository URL, and stop.

Acceptance criteria:

1. One supervisor (or manual operator) reads the brief and confirms target
   identity without guessing.
2. Exactly one worker executes the no-write check; a second check does not
   spawn a duplicate worker.
3. The receipt `SMOKE_TEST_OK` is posted back on the brief issue.
4. The accountable operator or designated reviewer verifies the receipt and
   closes the smoke brief.

Record the result in a private copy of
[`templates/workboard-initialization-record.md`](../templates/workboard-initialization-record.md).

## Phase 4: Activation Decision

Code preparation and runtime activation are separate decisions:

- **Manual-tracking boards** can start using GitHub issues immediately after
  Phase 1 and Phase 2 with no local supervisor or scheduler.
- **Supervised boards** activate local supervision or scheduled intake only
  after Phase 3 passes, rollback steps are documented, and the accountable
  operator explicitly approves activation.

## Production-Derived Upgrades

When initialization practices improve in live use, generalize the change back
into Workboard Core using [upstream synchronization](upstream-synchronization.md)
and validate with `scripts/check-upstream-sync.mjs`.

## Optional release discovery

Initialization does not enroll a board in updates. The
[stable v2 channel](stable-v2-channel.md) starts empty and requires a separately
reviewed baseline pin matching adopted bytes and modes. Keep update policy and
readiness private and separate from the updateable pin. V1 boards use the
non-writing migration report before establishing a clean v2 baseline. Neither a
channel result nor matching files authorizes activation or dispatch.

To receive the shared Agent OS guidance block, follow Agent OS's repository
opt-in procedure and have the board added to its opted-in repository list. This
is separate from Core release enrollment and does not authorize update
proposals, scheduled work, or activation.

The [inactive proposal template](board-update-proposals.md) does not change the
initialization phases. Enrollment is a separate board-owned review of a promoted
baseline, protected trusted tooling, default-off policy, runtime custody evidence
and repository-scoped authority. Notes-only remains valid indefinitely. A weekly
schedule requires explicit opt-in; installing a guide or instruction pointer does
not authorize it. Rehearse proposal, refusal, unknown-result reconciliation and
files-plus-pin rollback on a disposable board before any live pilot.
