# Set Up a Private Workboard

**Who this is for:** an AI agent whose operator pointed it at Workboard Core and
said something like "I want to set this up". Follow this page from top to
bottom. The operator should not need to read it.

The result is a new private GitHub repository, the operator's own Workboard
board, with Issues on, a `ready` label, a working **Workboard brief** issue
template, agent instructions (`AGENTS.md`) and a `README.md` that pins the Core
commit it was built from. Every organization uses this same public Core; never
fork or customize Core to set up a board.

New boards follow [published shared checks](shared-rules.md) by default.
Setup needs no release, reader installation or other question. The README pin
identifies only the starter bytes. It is neither an installed inventory nor a
shared release. Until a verified publication, draft only. For a known existing
board, [inspect in place](board-transition.md); never set it up over itself.

## Ground rules

- **Ask one question on the happy path:** the board name. Do not ask about
  visibility, owner, labels, templates or integrations. The board is always
  private.
- **Use only the operator's own GitHub sign-in.** Never create tokens, change
  account or organization settings, or use anyone else's credentials.
- **Never overwrite, rename, delete or change the visibility of anything that
  already exists.** Writes are add-only.
- **Install nothing else.** No CI workflows, webhooks, scheduled jobs, automatic
  dispatch, relays or enrollment in other systems. See
  [Optional integrations](#optional-integrations).
- **Do not clone, fork, open issues on or write to Workboard Core.** Read Core
  files through the GitHub API at the pinned commit.
- **Stop instead of guessing.** Each [stop](#stops) tells the operator what is
  wrong, what was and was not changed, and what they can do.

Commands use the GitHub CLI (`gh`) against github.com. If `GH_HOST` is set to
another host, unset it for these commands. An agent with another signed-in
GitHub client may make the same REST and GraphQL calls. Below, `<OWNER>` is the
verified board owner, `<NAME>` the board name, `<REPO_ID>` the repository's
numeric `id`, and `<CORE_COMMIT>` the pinned 40-character Core commit. Keep
working files in a new empty folder (`work=$(mktemp -d)`) and never write
anywhere else on the operator's computer.

## Step 1: Ask for the name

Ask exactly one question:

> What would you like to name your workboard? It becomes the name of a new
> private GitHub repository, for example `ops-workboard`.

A valid name has 1 to 100 characters, uses only letters, digits, `-`, `_` and
`.`, is not `.` or `..`, and does not end in `.git`. If the answer is not
valid, say which rule it breaks and ask again. Never change the name yourself,
not even to fix spacing or case; GitHub would silently rewrite invalid
characters, so an invalid name must never reach it.

## Step 2: Verify identity and owner

1. Confirm the sign-in and its scopes:

   ```sh
   gh auth status --hostname github.com
   gh api user --jq .login
   ```

   If no account is signed in, [stop](#stops) and ask the operator to sign in
   with `gh auth login`. If `gh auth status` lists token scopes and `repo` is
   not among them, stop and ask the operator to run `gh auth refresh -s repo`.
2. Choose the owner. If the operator explicitly named an organization for the
   board, in their request or in organization instructions they gave you, the
   owner is that organization. Otherwise the owner is the signed-in account.
   If they named more than one possible owner, stop and ask which one.
3. For an organization owner, confirm it exists and the operator can create
   private repositories there:

   ```sh
   gh api orgs/<OWNER> --jq .login
   gh api user/memberships/orgs/<OWNER> --jq '.state + " " + .role'
   gh api orgs/<OWNER> --jq .members_can_create_private_repositories
   ```

   Continue when membership is `active admin`, or `active member` and the
   setting is not `false`. A member may see no setting (`null`); then the
   create call decides. Any other result is a stop. Never fall back to the
   personal account or another organization.

## Step 3: Check the name

```sh
gh api repos/<OWNER>/<NAME> \
  --jq '[.id, .full_name, .private, .fork, .permissions.admin, .description] | @tsv'
```

- **Not found (HTTP 404):** go to [Step 4](#step-4-create-the-private-repository).
- **Found and all of these hold:** it is private, owned by `<OWNER>`, not a
  fork, the operator has admin permission, its description is exactly
  `Private Workboard board set up from Workboard Core`, and it holds no file
  outside the three board files from Step 6. Check the file shape with these
  listings; an empty repository answers HTTP 404 to the first, which needs confirmation:

  ```sh
  gh api repos/<OWNER>/<NAME>/contents --jq '.[].name'
  gh api repos/<OWNER>/<NAME>/contents/.github --jq '.[].name'
  gh api repos/<OWNER>/<NAME>/contents/.github/ISSUE_TEMPLATE --jq '.[].name'
  ```

  The top level may hold only `README.md`, `AGENTS.md` and `.github`;
  `.github` only `ISSUE_TEMPLATE`; and that folder only `workboard-brief.md`.
  Check the exact full name, description, default branch and ID against any
  earlier setup response. Run the [snapshot check](#snapshot-check); a 404
  alone is insufficient. On doubt stop. Record its `id` as
  `<REPO_ID>`, skip Step 4 and resume at [Step 5](#step-5-pin-core). If Steps
  6 and 7 find anything missing, first tell the operator which repository you
  found and what is missing, and ask whether to finish it; write nothing until
  they agree. A complete board needs no question.
- **Anything else** (a public repository, a fork, another description, another
  owner, other files): stop. The name is taken; ask the operator for a
  different name. Do not change the existing repository.

### Snapshot check

Use `default_branch` from the repository read, URL-encoding the branch name.
For a nonempty board record the commit and tree IDs, then read that exact tree:

```sh
gh api repos/<OWNER>/<NAME> --jq '[.id,.full_name,.default_branch]'
gh api repos/<OWNER>/<NAME>/commits/<DEFAULT_BRANCH> --jq '[.sha,.commit.tree.sha]'
gh api 'repos/<OWNER>/<NAME>/git/trees/<TREE_SHA>?recursive=1' --jq '{sha,truncated,tree}'
```

Require the same tree ID, `truncated: false`, only the expected directories
and regular `100644` blobs from Step 6. Record paths, modes and blob IDs.
If the repository appears empty, confirm it independently:

```sh
gh api graphql -f o='<OWNER>' -f n='<NAME>' \
  -f query='query($o:String!,$n:String!){repository(owner:$o,name:$n){databaseId isEmpty defaultBranchRef{name}}}' \
  --jq '.data.repository'
```

Require the same ID, `isEmpty: true` and `defaultBranchRef: null`. Missing
data, API errors or inconsistent observations stop setup.

## Step 4: Create the private repository

For the signed-in account use `user/repos`; for an organization use
`orgs/<OWNER>/repos`:

```sh
gh api -X POST user/repos \
  -f name='<NAME>' \
  -F private=true \
  -F has_issues=true \
  -F auto_init=false \
  -f description='Private Workboard board set up from Workboard Core' \
  --jq '[.id, .full_name, .private, .html_url] | @tsv'
```

The description marks the repository as this setup's own, so a retry can
resume it. Expect `private` to be `true` and the full name to be
`<OWNER>/<NAME>`; otherwise stop. Record the response's `id` as `<REPO_ID>`.

- **HTTP 422 (name already exists):** stop. The name may belong to a repository
  the operator cannot see.
- **HTTP 401, 403 or 404:** stop. The operator lacks permission to create
  private repositories under `<OWNER>`.
- **No response, a timeout or HTTP 5xx:** run Step 3 once more. Resume if it
  finds this setup's repository; otherwise stop and report that creation is
  unconfirmed.

## Step 5: Pin Core

If the board already has a `README.md` (a resumed setup), reuse its pin so all
board files come from one commit:

```sh
gh api -H 'Accept: application/vnd.github.raw' \
  repos/<OWNER>/<NAME>/contents/README.md
```

Take `<CORE_COMMIT>` from its line ``Workboard Core commit: `<40 hex>` ``. Require exactly one such line
in an existing file. Verify the pin belongs to canonical Core main history,
not just a reachable PR object:

```sh
gh api 'repos/2xgrowthagency/workboard-core/compare/<CORE_COMMIT>...main' --jq '[.status,.base_commit.sha,.merge_base_commit.sha]'
```

Expect `identical` or `ahead` and both IDs equal to `<CORE_COMMIT>`. Stop
on ambiguity. Only if README is absent on a confirmed empty board, pin the
current Core main:

```sh
gh api repos/2xgrowthagency/workboard-core/commits/main --jq .sha
```

## Step 6: Add the board files

On replay **before any writes**, render all three files. For a complete board with
owner edits or a prior transition, [inspect the references](board-transition.md)
without writing. Report its actual state and link and stop setup; never reset
its source. Otherwise verify the existing files form an exact
prefix in the order below. Route old
fixed references to owner review, never convert as part of a retry. Stop on a
conflict, missing pin with other files present, pause or refusal. For partial
setup get the Step 3 agreement and finish only from that same pinned source;
report an older starter as unconverted. Never assume it follows shared rules.

Immediately before each write in Steps 6 and 7, re-read the repository and
continue only if it is unchanged:

```sh
gh api repos/<OWNER>/<NAME> --jq '[.id, .private, .owner.login, .full_name, .default_branch] | @tsv'
```

Require `<REPO_ID>`, `true`, `<OWNER>`, the exact full name and the expected
branch. Repeat the [snapshot check](#snapshot-check). Require the same head
and tree, including only confirmed additions from this run. For each successful
PUT record its `commit.sha` as the next expected head and `content.sha` as
the added blob ID. Settings and label writes must not move the head.
If anything differs, stop:
never repair visibility or ownership.

Write these files in this order, so the pin lands first:

| Board path | Core source at `<CORE_COMMIT>` |
| --- | --- |
| `README.md` | `templates/board/README.md` |
| `AGENTS.md` | `templates/board/AGENTS.md` |
| `.github/ISSUE_TEMPLATE/workboard-brief.md` | `templates/board/workboard-brief.md` |

For each file:

1. Fetch the source exactly:

   ```sh
   gh api -H 'Accept: application/vnd.github.raw' \
     'repos/2xgrowthagency/workboard-core/contents/<SOURCE>?ref=<CORE_COMMIT>' \
     > "$work/source.md"
   ```

   If the command fails, stop; never render from a partial or old file.

2. Replace every `{{BOARD_NAME}}` with `<NAME>`, `{{BOARD_OWNER}}` with
   `<OWNER>` and `{{CORE_COMMIT}}` with `<CORE_COMMIT>`, saving the result as
   `"$work/rendered.md"`. Change nothing else, including whitespace and the
   final newline. If any `{{` remains, stop.
3. Read the board path with the raw command from Step 5.
   - **Not found:** create it:

     ```sh
     gh api -X PUT repos/<OWNER>/<NAME>/contents/<BOARD_PATH> \
       -f message='Set up workboard: add <BOARD_PATH>' \
       -f content="$(base64 < "$work/rendered.md" | tr -d '\n')" \
       --jq '[.content.path,.content.sha,.commit.sha]'
     ```

   - **Found and byte-for-byte equal to the rendered file:** leave it.
   - **Found and different:** stop. Someone changed the board; never overwrite.

If a write fails or times out, read the path again before deciding: present
and equal means it landed; absent means stop and report what is missing.
Reconcile uncertain settings and label writes by fresh readback too; never
retry blindly.

## Step 7: Issues and the `ready` label

```sh
gh api repos/<OWNER>/<NAME> --jq '[.id, .private, .owner.login, .has_issues] | @tsv'
gh api repos/<OWNER>/<NAME>/labels/ready --jq .name
```

If the id, privacy or owner differ from `<REPO_ID>`, `true` and `<OWNER>`,
stop. If `has_issues` is
`false`, turn it on with
`gh api -X PATCH repos/<OWNER>/<NAME> -F has_issues=true`. If the label is not
found, create it; keep an existing `ready` label as it is:

```sh
gh api -X POST repos/<OWNER>/<NAME>/labels \
  -f name=ready -f color=0e8a16 \
  -f description='Ready for pickup subject to authority checks'
```

## Step 8: Read everything back

Report success only when every check passes:

1. `gh api repos/<OWNER>/<NAME> --jq '[.id, .full_name, .private, .has_issues, .description, .html_url] | @tsv'`
   shows `<REPO_ID>`, `<OWNER>/<NAME>`, `true`, `true` and the setup
   description.
2. `gh api repos/<OWNER>/<NAME>/labels/ready --jq .name` prints `ready`.
3. Each of the three board files reads back byte-for-byte equal to its rendered
   file.
4. GitHub recognizes the issue template:

   ```sh
   gh api graphql \
     -f query='query($o:String!,$n:String!){repository(owner:$o,name:$n){issueTemplates{name}}}' \
     -f o='<OWNER>' -f n='<NAME>' \
     --jq '.data.repository.issueTemplates[].name'
   ```

   The output includes `Workboard brief`.
5. `gh api repos/2xgrowthagency/workboard-core/commits/<CORE_COMMIT> --jq .sha`
   prints `<CORE_COMMIT>`.

## Step 9: Return the link

Tell the operator, briefly:

- the board's link (`html_url`) and that it is private;
- what it has: Issues, the `ready` label, the **Workboard brief** template,
  `AGENTS.md` and the Core pin;
- that nothing else was installed: no CI, webhooks, scheduled jobs or
  automatic dispatch;
- that it is manual; report shared checks as following or unconverted, and
  separately whether the [published release](shared-rules.md) verified. On an
  empty or unavailable channel say “draft only”; do not mark a brief ready;
- the operator’s own verified `ready` jobs follow normal pickup. For each
  teammate-agent job, even a scout, follow
  [operator acceptance](workboard-workflow.md#operator-acceptance-before-pickup):
  review privately and wait for direct acceptance of the final scope before
  posting or starting. Use the owner’s direct private conversation with the
  agent by default, never a relay or issue comment. One acceptance suffices
  for that scope after normal checks; verify posting permission separately;
- the next step when verified: open a first issue with the **Workboard brief** template, for
  example a harmless read-only `scout` brief with `Merger: NONE`;
- that they can ask you to “create a ticket” now; you return a draft and file
  nothing. Check the board's `README.md` for a create-ticket link. If it has
  one, say so. If not, as on a board resumed from an older pin, keep the pin and
  give the operator the
  [skill's own link](https://github.com/2xgrowthagency/workboard-core/blob/main/docs/skills/create-ticket/SKILL.md).

## Stops

At a stop, make no further writes. Tell the operator in plain words:

1. what is wrong and why you stopped;
2. what already exists on GitHub and what is missing, so nothing is claimed
   that did not happen;
3. what they can do: sign in, get permission from an organization admin,
   choose another name or owner, or fix the conflicting file.

Asking again with the same name is always safe: Step 3 resumes this setup's
repository and every later step skips what is already correct.

## Optional integrations

Following shared checks requires no integration. This board stays manual. It has no in-place
upgrade to a full Core installation or Core update proposals. Its README pin
identifies the template source, not a managed release. Do not apply a Core
patch over it. For supervised execution or managed upgrades, start a separate
[full board](new-workboard-initialization.md) in an empty private repository.
Leave the existing board and its issues intact.

Set up an integration only when the operator asks for it by name after the
board exists. Each needs its own reviewed change on the board with explicit
operator approval. None is needed to use the board.

- **Webhook relay:** register a GitHub webhook only after the operator confirms
  the recipient URL and the events and data it receives; never invent a
  recipient.
- **Shared company guidance:** an organization that keeps policies in a
  governance repository, such as 2x Growth Agency's `2x-agent-os`, enrolls a
  board through that repository's own opt-in procedure.
