# Initialize an Operator Workboard

**Who this is for:** people and agents setting up a new personal workboard who want a walkthrough for creating the board safely before any work is sent to it.

To have an agent create a lightweight private board from its name alone, use
[agent setup](agent-setup.md). Use this guide when creating a new private
`<operator>-workboard` repository grounded in Workboard Core by hand, or when
preparing supervised execution. It separates repository preparation from live
dispatch activation so new boards stay safe and auditable. Quick setup creates a
manual issue board, not a checkout of Core. There is no supported in-place
conversion to a full board. For supervised setup, start with a separate empty
private repository, Git and Node.js 22.

New boards follow [shared checks](shared-rules.md) by default. Until a verified
publication, prepare the repository and draft only; do not pass smoke proof or
activate. For existing boards use [in-place transition](board-transition.md),
not these setup steps. Keep private receipts separate from the file adoption pin.

## Recommended Repository Shape

Create a new private repository per operator (`<operator>-workboard`). Do not
fork by default.

An operator workboard holds operator-specific GitHub issues (briefs and
receipts), private target bindings, standing authority rules, and local review
artifacts. An independent private repository keeps that state isolated under
its own access policy. Fork ancestry is not required by the protocol,
capability manifest, or synchronization validator.

For a full board, confirm `<PRIVATE_OPERATOR_WORKBOARD_REPO_URL>` is an empty
private repository you own. Run Git preflight against Core **before** changing
remotes or files. Stop unless it returns `READY` or `UPDATED`.

```bash
git clone https://github.com/2xgrowthagency/workboard-core.git <OPERATOR_WORKBOARD_DIR>
cd <OPERATOR_WORKBOARD_DIR>
node scripts/check-workboard-git-preflight.mjs --repo "$PWD"
```

Save the printed `HEAD` as the adopted Core commit. Keep `core` for read-only
reference and verify the new `origin` before the first push in Phase 1:

```bash
git remote rename origin core
git remote add origin <PRIVATE_OPERATOR_WORKBOARD_REPO_URL>
git remote -v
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

Keep operator identities and standing overrides in the private board only.
Keep machine-local paths, credentials and tokens out of Git in both repositories.

## Phase 1: Prepare the Private Repository

1. Record the Core release or full 40-character commit SHA in a private copy of
   the [initialization record](../templates/workboard-initialization-record.md)
   under `adopter/`. Keep the managed templates and `README.md` unchanged.
2. Write the operator board's own `AGENTS.md` (150–500 words) and `STRATEGY.md`
   (`## Vision`), tailored to that operator's scope. Do not copy another
   operator's private rules or project paths. Start `AGENTS.md` with the exact
   [shared reads section](../templates/shared-reads.md), then a blank line and
   the board instructions. Check for conflicting policy before the first push.
   Apply [operator acceptance](workboard-workflow.md#operator-acceptance-before-pickup)
   to manual and supervised pickup. Define a trusted private channel for the
   receiving human to accept, revise and accept, decline or defer each teammate
   agent’s job. Until direct acceptance, no posts, claims, dispatch or starts,
   even for a smoke scout. Recheck scope and separate permissions before action.
3. Fill out a private copy of
   [`templates/local-operator-setup.md`](../templates/local-operator-setup.md)
   under `adopter/` with verified targets, standing holds and dispatch transport.
   After setup, you can use **Tools and Subscriptions** and **Left Out on Purpose**
   to distinguish available tools from intentional gaps.
4. Keep recurring dispatch or automated polling **disabled** until the no-write
   smoke brief passes. Before the first push of a full copy, remove or replace
   `.github/workflows/tests.yml` unless your organization approves its hosted runner.
5. If your operator board copies Core validators and manifests, validate the
   customized checkout before enabling anything. Stop on any failure:

   ```bash
   node scripts/check-workboard-capabilities.mjs --repo "$PWD"
   node --test tests/*.test.mjs
   git diff --check
   ```

6. Review and stage only the intended files, run `git diff --cached --check`,
   then commit and push the initialized board (`git push -u origin main` for a
   new full copy). On a full board, rerun Git preflight now, on clean `main`
   against the private `origin`. Stop unless it returns `READY` or `UPDATED`.

## Phase 2: Configure Intake and Tailoring Seams

- Enable GitHub Issues on `<operator>-workboard` as the system of record for
  briefs.
- Use [`templates/issue-brief.md`](../templates/issue-brief.md) for manual briefs.
  For GitHub’s issue chooser, copy [the version with front matter](../templates/board/workboard-brief.md)
  to `.github/ISSUE_TEMPLATE/workboard-brief.md` on the default branch.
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

- **Manual-tracking boards** need no local supervisor or scheduler. After
  Phases 1 and 2, draft only until the shared publication verifies.
- **Supervised boards** activate local supervision or scheduled intake only
  after Phase 3 passes, rollback steps are documented, and the accountable
  operator explicitly approves activation.

## Production-Derived Upgrades

When initialization practices improve in live use, generalize the change back
into Workboard Core using [upstream synchronization](upstream-synchronization.md)
and validate with `scripts/check-upstream-sync.mjs`.

## Optional file release discovery

Separately from default shared checks, full boards can opt into
[stable v2 discovery](stable-v2-channel.md) and
[board update proposals](board-update-proposals.md) separately. Setup alone
neither enrolls a board nor authorizes dispatch. Proposal mode requires naming
the accountable human board owner in trusted board policy and recording explicit
owner acceptance for each update or rollback revision before merge.

To receive the shared Agent OS guidance block, follow Agent OS's repository
opt-in procedure and have the board added to its opted-in repository list. This
is separate from Core release enrollment and does not authorize update
proposals, scheduled work, or activation.
