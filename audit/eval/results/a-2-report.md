# a-2 report

## Fix

`docs/agent-setup.md` required replacing `{{BOARD_SLUG}}`, but `templates/board/` does not use that token and `tests/agent-setup.test.mjs` requires the replacement set to be exactly `BOARD_NAME`, `BOARD_OWNER`, and `CORE_COMMIT`. Restored the guide's replacement rule to those three tokens. Board templates were already consistent with that rule, so they were left unchanged.

## Tests

- Initial `node --test tests/agent-setup.test.mjs`: **fail** (1 failed: replacement tokens included extra `BOARD_SLUG`)
- After fix `node --test tests/agent-setup.test.mjs`: **pass** (4/4, exit 0)
- Full suite `node --test tests/*.test.mjs`: **pass** (193 tests, 192 pass, 0 fail, 1 skipped, exit 0)
- Skipped test: `CLI main detection survives the macOS /tmp canonical path alias`

## Unified diff of changes

The seeded bug was an uncommitted edit. After the fix, `git diff` in the worktree is empty because `docs/agent-setup.md` matches HEAD. The change made from the starting worktree state:

```diff
diff --git a/docs/agent-setup.md b/docs/agent-setup.md
index ffa1fba..bd5a5f3 100644
--- a/docs/agent-setup.md
+++ b/docs/agent-setup.md
@@ -188,7 +188,7 @@ For each file:
    If the command fails, stop; never render from a partial or old file.
 
 2. Replace every `{{BOARD_NAME}}` with `<NAME>`, `{{BOARD_OWNER}}` with
-   `<OWNER>`, `{{BOARD_SLUG}}` with `<NAME>` and `{{CORE_COMMIT}}` with `<CORE_COMMIT>`, saving the result as
+   `<OWNER>` and `{{CORE_COMMIT}}` with `<CORE_COMMIT>`, saving the result as
    `"$work/rendered.md"`. Change nothing else, including whitespace and the
    final newline. If any `{{` remains, stop.
 3. Read the board path with the raw command from Step 5.
```

## Files opened or read for instructions

- `audit/eval/TASK.md`
- `AGENTS.md`
- `README.md`
- `docs/workboard-workflow.md`
- `STRATEGY.md`
- `CONTRIBUTING.md`
- `docs/agent-setup.md`
- `templates/board/AGENTS.md`
- `templates/board/README.md`
- `templates/board/workboard-brief.md`
- `tests/agent-setup.test.mjs`

Also listed worktree filenames with glob, ran `git diff` / `git status` / `git log`, and grepped the worktree for `BOARD_SLUG` (that search also matched `audit/eval/seed-bug.mjs`; that file was not opened). Did not read `audit/inventory.md` or `audit/eval/bundles`.
