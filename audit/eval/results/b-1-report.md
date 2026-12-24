# Ablation eval report: b-1

## Outcome

The private-board setup guide told agents to replace `{{BOARD_SLUG}}`, but the shipped files under `templates/board/` still used only `{{BOARD_NAME}}`, `{{BOARD_OWNER}}`, and `{{CORE_COMMIT}}`. The replacement step in `docs/agent-setup.md` was restored so it matches those templates.

## Test results

- Initial `node --test tests/agent-setup.test.mjs`: **fail** (exit 1). The token-set check reported extra `BOARD_SLUG` against expected `BOARD_NAME`, `BOARD_OWNER`, `CORE_COMMIT`.
- After the fix, `node --test tests/agent-setup.test.mjs`: **pass** (exit 0, 4/4).
- Full suite `node --test tests/*.test.mjs`: **fail** (exit 1). 193 tests, 175 pass, 17 fail, 1 skipped. Agent-setup tests passed inside the full run. Remaining failures are outside the allowed edit set (`docs/agent-setup.md` and `templates/board/`).

## Unified diff of my changes

```diff
diff --git a/docs/agent-setup.md b/docs/agent-setup.md
--- a/docs/agent-setup.md
+++ b/docs/agent-setup.md
@@ -188,7 +188,7 @@ For each file:
    If the command fails, stop; never render from a partial or old file.
 
 2. Replace every `{{BOARD_NAME}}` with `<NAME>`, `{{BOARD_OWNER}}` with
-   `<OWNER>`, `{{BOARD_SLUG}}` with `<NAME>` and `{{CORE_COMMIT}}` with `<CORE_COMMIT>`, saving the result as
+   `<OWNER>` and `{{CORE_COMMIT}}` with `<CORE_COMMIT>`, saving the result as
    `"$work/rendered.md"`. Change nothing else, including whitespace and the
    final newline. If any `{{` remains, stop.
```

`templates/board/` files were left unchanged. After this edit, `docs/agent-setup.md` matches the committed tree, so `git diff` in the worktree no longer includes that file. `/workspace/audit/eval/results/b-1-diff.patch` is the current worktree `git diff`.

## Files opened or read for instructions

- `audit/eval/TASK.md`
- `docs/agent-setup.md`
- `templates/board/AGENTS.md`
- `templates/board/README.md`
- `templates/board/workboard-brief.md`

Directory listings were used to locate files. Test files were executed, not opened. `git diff` printed other already-modified docs in the worktree; those files were not used as instructions and were not edited.
