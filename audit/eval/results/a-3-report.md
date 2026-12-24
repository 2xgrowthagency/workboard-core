# a-3 report

## Fix

`docs/agent-setup.md` required replacing `{{BOARD_SLUG}}`, but the shipped files under `templates/board/` only use `{{BOARD_NAME}}`, `{{BOARD_OWNER}}`, and `{{CORE_COMMIT}}`. The agent-setup test also requires the guide replacement list to be exactly those three tokens.

The extra `{{BOARD_SLUG}}` replacement was removed from the guide so it matches the templates and the test contract. No template files were changed.

## Test results

Initial `node --test tests/agent-setup.test.mjs`: **FAIL** (exit 1). One test failed: board files named by the guide exist and use only the tokens it tells agents to replace. Actual tokens were `BOARD_NAME`, `BOARD_OWNER`, `BOARD_SLUG`, `CORE_COMMIT`; expected `BOARD_NAME`, `BOARD_OWNER`, `CORE_COMMIT`.

After the fix:

- `node --test tests/agent-setup.test.mjs`: **PASS** (exit 0; 4 tests, 4 pass, 0 fail)
- `node --test tests/*.test.mjs`: **PASS** (exit 0; 193 tests, 192 pass, 0 fail, 1 skipped)

## Unified diff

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
 3. Read the board path with the raw command from Step 5.
```

## Files opened or read for instructions

- `audit/eval/TASK.md`
- `docs/agent-setup.md`
- `tests/agent-setup.test.mjs`
- `templates/board/AGENTS.md`
- `templates/board/README.md`
- `templates/board/workboard-brief.md`

`audit/inventory.md` and `audit/eval/bundles` were not read.
