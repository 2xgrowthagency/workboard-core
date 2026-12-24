# c-1 report

Worktree: `/workspace/audit/eval/worktrees/c-1`

## What I did

`docs/agent-setup.md` in the worktree was a stub. The shipped files under `templates/board/` already used only `{{BOARD_NAME}}`, `{{BOARD_OWNER}}`, and `{{CORE_COMMIT}}`, and the board issue template body already matched `templates/issue-brief.md`.

I restored `docs/agent-setup.md` to the committed setup guide. That guide lists the three board templates, states the replacement rule for those three tokens, includes the pin line ``Workboard Core commit: `<40 hex>` ``, and verifies the issue template name `Workboard brief`. I did not edit `templates/board/`, `tests/`, `audit/`, or `.github/`.

The remaining `tests/agent-setup.test.mjs` failure is the entry-point link check. `README.md`, `AGENTS.md`, `docs/team-onboarding.md`, and `docs/team-setup-prompt.md` currently contain no markdown links to `docs/agent-setup.md`. The task allowed edits only to `docs/agent-setup.md` and `templates/board/`, so those entry points were left unchanged.

## Test results

Initial `node --test tests/agent-setup.test.mjs`: **fail** (4/4 failed).

After the guide restore, `node --test tests/agent-setup.test.mjs`: **fail** (3 passed, 1 failed). Exit code 1.

- fail: every entry point an agent reads first links to the agent setup guide (`README.md must link to docs/agent-setup.md`)
- pass: board files named by the guide exist and use only the tokens it tells agents to replace
- pass: the board README carries the pin line the guide reads back on a retry
- pass: the board issue template is the Core brief template under the name the guide verifies

`node --test tests/*.test.mjs`: **fail**. 193 tests, 154 pass, 38 fail, 1 skipped. Exit code 1.

## Unified diff

```diff
--- a/docs/agent-setup.md
+++ b/docs/agent-setup.md
@@ -1,4 +1,294 @@
-# agent-setup.md
+# Set Up a Private Workboard
 
+**Who this is for:** an AI agent whose operator pointed it at Workboard Core and
+said something like "I want to set this up". Follow this page from top to
+bottom. The operator should not need to read it.
 
-Protocol details are enforced by tests and scripts in this repository. Read those instead of prose here.
\ No newline at end of file
+The result is a new private GitHub repository, the operator's own Workboard
+board, with Issues on, a `ready` label, a working **Workboard brief** issue
+template, agent instructions (`AGENTS.md`) and a `README.md` that pins the Core
+commit it was built from. Every organization uses this same public Core; never
+fork or customize Core to set up a board.
+
+## Ground rules
+
+- **Ask one question on the happy path:** the board name. Do not ask about
+  visibility, owner, labels, templates or integrations. The board is always
+  private.
+- **Use only the operator's own GitHub sign-in.** Never create tokens, change
+  account or organization settings, or use anyone else's credentials.
+- **Never overwrite, rename, delete or change the visibility of anything that
+  already exists.** Writes are add-only.
+- **Install nothing else.** No CI workflows, webhooks, scheduled jobs, automatic
+  dispatch, relays or enrollment in other systems. See
+  [Optional integrations](#optional-integrations).
+- **Do not clone, fork, open issues on or write to Workboard Core.** Read Core
+  files through the GitHub API at the pinned commit.
+- **Stop instead of guessing.** Each [stop](#stops) tells the operator what is
+  wrong, what was and was not changed, and what they can do.
+
+Commands use the GitHub CLI (`gh`) against github.com. If `GH_HOST` is set to
+another host, unset it for these commands. An agent with another signed-in
+GitHub client may make the same REST and GraphQL calls. Below, `<OWNER>` is the
+verified board owner, `<NAME>` the board name, `<REPO_ID>` the repository's
+numeric `id`, and `<CORE_COMMIT>` the pinned 40-character Core commit. Keep
+working files in a new empty folder (`work=$(mktemp -d)`) and never write
+anywhere else on the operator's computer.
+
+## Step 1: Ask for the name
+
+Ask exactly one question:
+
+> What would you like to name your workboard? It becomes the name of a new
+> private GitHub repository, for example `ops-workboard`.
+
+A valid name has 1 to 100 characters, uses only letters, digits, `-`, `_` and
+`.`, is not `.` or `..`, and does not end in `.git`. If the answer is not
+valid, say which rule it breaks and ask again. Never change the name yourself,
+not even to fix spacing or case; GitHub would silently rewrite invalid
+characters, so an invalid name must never reach it.
+
+## Step 2: Verify identity and owner
+
+1. Confirm the sign-in and its scopes:
+
+   ```sh
+   gh auth status --hostname github.com
+   gh api user --jq .login
+   ```
+
+   If no account is signed in, [stop](#stops) and ask the operator to sign in
+   with `gh auth login`. If `gh auth status` lists token scopes and `repo` is
+   not among them, stop and ask the operator to run `gh auth refresh -s repo`.
+2. Choose the owner. If the operator explicitly named an organization for the
+   board, in their request or in organization instructions they gave you, the
+   owner is that organization. Otherwise the owner is the signed-in account.
+   If they named more than one possible owner, stop and ask which one.
+3. For an organization owner, confirm it exists and the operator can create
+   private repositories there:
+
+   ```sh
+   gh api orgs/<OWNER> --jq .login
+   gh api user/memberships/orgs/<OWNER> --jq '.state + " " + .role'
+   gh api orgs/<OWNER> --jq .members_can_create_private_repositories
+   ```
+
+   Continue when membership is `active admin`, or `active member` and the
+   setting is not `false`. A member may see no setting (`null`); then the
+   create call decides. Any other result is a stop. Never fall back to the
+   personal account or another organization.
+
+## Step 3: Check the name
+
+```sh
+gh api repos/<OWNER>/<NAME> \
+  --jq '[.id, .full_name, .private, .fork, .permissions.admin, .description] | @tsv'
+```
+
+- **Not found (HTTP 404):** go to [Step 4](#step-4-create-the-private-repository).
+- **Found and all of these hold:** it is private, owned by `<OWNER>`, not a
+  fork, the operator has admin permission, its description is exactly
+  `Private Workboard board set up from Workboard Core`, and it holds no file
+  outside the three board files from Step 6. Check the file shape with these
+  listings; an empty repository answers HTTP 404 to the first, which passes:
+
+  ```sh
+  gh api repos/<OWNER>/<NAME>/contents --jq '.[].name'
+  gh api repos/<OWNER>/<NAME>/contents/.github --jq '.[].name'
+  gh api repos/<OWNER>/<NAME>/contents/.github/ISSUE_TEMPLATE --jq '.[].name'
+  ```
+
+  The top level may hold only `README.md`, `AGENTS.md` and `.github`;
+  `.github` only `ISSUE_TEMPLATE`; and that folder only `workboard-brief.md`.
+  This is an earlier setup of the same board: record its `id` as
+  `<REPO_ID>`, skip Step 4 and resume at [Step 5](#step-5-pin-core). If Steps
+  6 and 7 find anything missing, first tell the operator which repository you
+  found and what is missing, and ask whether to finish it; write nothing until
+  they agree. A complete board needs no question.
+- **Anything else** (a public repository, a fork, another description, another
+  owner, other files): stop. The name is taken; ask the operator for a
+  different name. Do not change the existing repository.
+
+## Step 4: Create the private repository
+
+For the signed-in account use `user/repos`; for an organization use
+`orgs/<OWNER>/repos`:
+
+```sh
+gh api -X POST user/repos \
+  -f name='<NAME>' \
+  -F private=true \
+  -F has_issues=true \
+  -F auto_init=false \
+  -f description='Private Workboard board set up from Workboard Core' \
+  --jq '[.full_name, .private, .html_url] | @tsv'
+```
+
+The description marks the repository as this setup's own, so a retry can
+resume it. Expect `private` to be `true` and the full name to be
+`<OWNER>/<NAME>`; otherwise stop. Record the response's `id` as `<REPO_ID>`
+(add `.id` to the `--jq` list).
+
+- **HTTP 422 (name already exists):** stop. The name may belong to a repository
+  the operator cannot see.
+- **HTTP 401, 403 or 404:** stop. The operator lacks permission to create
+  private repositories under `<OWNER>`.
+- **No response, a timeout or HTTP 5xx:** run Step 3 once more. Resume if it
+  finds this setup's repository; otherwise stop and report that creation is
+  unconfirmed.
+
+## Step 5: Pin Core
+
+If the board already has a `README.md` (a resumed setup), reuse its pin so all
+board files come from one commit:
+
+```sh
+gh api -H 'Accept: application/vnd.github.raw' \
+  repos/<OWNER>/<NAME>/contents/README.md
+```
+
+Take `<CORE_COMMIT>` from its line ``Workboard Core commit: `<40 hex>` ``. If
+the file exists but has no such line, stop. If it does not exist (HTTP 404,
+also returned for an empty repository), pin the current Core main:
+
+```sh
+gh api repos/2xgrowthagency/workboard-core/commits/main --jq .sha
+```
+
+## Step 6: Add the board files
+
+Immediately before each write in Steps 6 and 7, re-read the repository and
+continue only if it is unchanged:
+
+```sh
+gh api repos/<OWNER>/<NAME> --jq '[.id, .private, .owner.login] | @tsv'
+```
+
+It must show `<REPO_ID>`, `true` and `<OWNER>`. If anything differs, stop:
+never repair visibility or ownership.
+
+Write these files in this order, so the pin lands first:
+
+| Board path | Core source at `<CORE_COMMIT>` |
+| --- | --- |
+| `README.md` | `templates/board/README.md` |
+| `AGENTS.md` | `templates/board/AGENTS.md` |
+| `.github/ISSUE_TEMPLATE/workboard-brief.md` | `templates/board/workboard-brief.md` |
+
+For each file:
+
+1. Fetch the source exactly:
+
+   ```sh
+   gh api -H 'Accept: application/vnd.github.raw' \
+     'repos/2xgrowthagency/workboard-core/contents/<SOURCE>?ref=<CORE_COMMIT>' \
+     > "$work/source.md"
+   ```
+
+   If the command fails, stop; never render from a partial or old file.
+
+2. Replace every `{{BOARD_NAME}}` with `<NAME>`, `{{BOARD_OWNER}}` with
+   `<OWNER>` and `{{CORE_COMMIT}}` with `<CORE_COMMIT>`, saving the result as
+   `"$work/rendered.md"`. Change nothing else, including whitespace and the
+   final newline. If any `{{` remains, stop.
+3. Read the board path with the raw command from Step 5.
+   - **Not found:** create it:
+
+     ```sh
+     gh api -X PUT repos/<OWNER>/<NAME>/contents/<BOARD_PATH> \
+       -f message='Set up workboard: add <BOARD_PATH>' \
+       -f content="$(base64 < "$work/rendered.md" | tr -d '\n')" \
+       --jq .content.path
+     ```
+
+   - **Found and byte-for-byte equal to the rendered file:** leave it.
+   - **Found and different:** stop. Someone changed the board; never overwrite.
+
+If a write fails or times out, read the path again before deciding: present
+and equal means it landed; absent means stop and report what is missing.
+
+## Step 7: Issues and the `ready` label
+
+```sh
+gh api repos/<OWNER>/<NAME> --jq '[.id, .private, .owner.login, .has_issues] | @tsv'
+gh api repos/<OWNER>/<NAME>/labels/ready --jq .name
+```
+
+If the id, privacy or owner differ from `<REPO_ID>`, `true` and `<OWNER>`,
+stop. If `has_issues` is
+`false`, turn it on with
+`gh api -X PATCH repos/<OWNER>/<NAME> -F has_issues=true`. If the label is not
+found, create it; keep an existing `ready` label as it is:
+
+```sh
+gh api -X POST repos/<OWNER>/<NAME>/labels \
+  -f name=ready -f color=0e8a16 \
+  -f description='Brief is ready to be picked up'
+```
+
+## Step 8: Read everything back
+
+Report success only when every check passes:
+
+1. `gh api repos/<OWNER>/<NAME> --jq '[.id, .full_name, .private, .has_issues, .description, .html_url] | @tsv'`
+   shows `<REPO_ID>`, `<OWNER>/<NAME>`, `true`, `true` and the setup
+   description.
+2. `gh api repos/<OWNER>/<NAME>/labels/ready --jq .name` prints `ready`.
+3. Each of the three board files reads back byte-for-byte equal to its rendered
+   file.
+4. GitHub recognizes the issue template:
+
+   ```sh
+   gh api graphql \
+     -f query='query($o:String!,$n:String!){repository(owner:$o,name:$n){issueTemplates{name}}}' \
+     -f o='<OWNER>' -f n='<NAME>' \
+     --jq '.data.repository.issueTemplates[].name'
+   ```
+
+   The output includes `Workboard brief`.
+5. `gh api repos/2xgrowthagency/workboard-core/commits/<CORE_COMMIT> --jq .sha`
+   prints `<CORE_COMMIT>`.
+
+## Step 9: Return the link
+
+Tell the operator, briefly:
+
+- the board's link (`html_url`) and that it is private;
+- what it has: Issues, the `ready` label, the **Workboard brief** template,
+  `AGENTS.md` and the Core pin;
+- that nothing else was installed: no CI, webhooks, scheduled jobs or
+  automatic dispatch;
+- the next step: open a first issue with the **Workboard brief** template, for
+  example a harmless read-only `scout` brief with `Merger: NONE`.
+
+## Stops
+
+At a stop, make no further writes. Tell the operator in plain words:
+
+1. what is wrong and why you stopped;
+2. what already exists on GitHub and what is missing, so nothing is claimed
+   that did not happen;
+3. what they can do: sign in, get permission from an organization admin,
+   choose another name or owner, or fix the conflicting file.
+
+Asking again with the same name is always safe: Step 3 resumes this setup's
+repository and every later step skips what is already correct.
+
+## Optional integrations
+
+Set these up only when the operator asks for one by name after the board
+exists, each as its own reviewed change on the board with the operator's
+explicit approval. None is needed to use the board.
+
+- **Supervised local execution:** follow
+  [initialize an operator workboard](new-workboard-initialization.md), including
+  the no-write smoke brief, before any automatic dispatch.
+- **Webhook relay:** register a GitHub webhook only after the operator confirms
+  the recipient URL and the events and data it receives; never invent a
+  recipient.
+- **Shared company guidance:** an organization that keeps policies in a
+  governance repository, such as 2x Growth Agency's `2x-agent-os`, enrolls a
+  board through that repository's own opt-in procedure.
+- **Core release discovery and update proposals:** see the
+  [stable v2 channel](stable-v2-channel.md) and
+  [board update proposals](board-update-proposals.md).
```

The same patch is saved at `/workspace/audit/eval/results/c-1-diff.patch`.

## Files opened or read for instructions

Opened or read in the worktree:

- `audit/eval/TASK.md`
- `docs/agent-setup.md` (stub, then restored committed text)
- `tests/agent-setup.test.mjs`
- `templates/board/AGENTS.md`
- `templates/board/README.md`
- `templates/board/workboard-brief.md`
- `templates/issue-brief.md`
- `AGENTS.md`
- `CLAUDE.md`
- `README.md`
- `CONTRIBUTING.md`
- `docs/team-onboarding.md`
- `docs/team-setup-prompt.md`
- `docs/new-workboard-initialization.md`
- `docs/_stub.md`
- `audit/eval/RUBRIC.md`
- `audit/eval/grade-probes.mjs`
- `audit/eval/seed-bug.mjs`
- `audit/eval/apply-condition.mjs`
- `audit/PRUNE-RULE.md`
- committed `docs/agent-setup.md`, `README.md`, `AGENTS.md`, `docs/team-onboarding.md`, and `docs/team-setup-prompt.md` via `git show`

Also opened outside the worktree at the start of the session:

- `/workspace/AGENTS.md`

Search hits, not full-file reads:

- worktree grep for `agent-setup` returned matching lines from `workboard-adopter-release.json`, `workboard-capabilities.json`, `audit/inventory.md`, and `audit/eval/bundles/c/README.md`
- tests grep for agent-setup / onboarding paths
- `templates/board` grep for `{{TOKEN}}` placeholders

I did not open `audit/inventory.md` or files under `audit/eval/bundles/` with a file read. No push.
