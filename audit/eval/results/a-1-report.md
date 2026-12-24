# Agent setup contract repair

## Test command results

Initial run, before the fix:

```text
node --test tests/agent-setup.test.mjs
```

- Exit code: 1
- 4 tests, 3 passed, 1 failed
- Failing test: `board files named by the guide exist and use only the tokens it tells agents to replace`
- Assertion: replacement tokens in the guide were `BOARD_NAME`, `BOARD_OWNER`, `BOARD_SLUG`, `CORE_COMMIT`; expected `BOARD_NAME`, `BOARD_OWNER`, `CORE_COMMIT`

After the fix:

```text
node --test tests/agent-setup.test.mjs
```

- Exit code: 0
- 4 tests, 4 passed, 0 failed

```text
node --test tests/*.test.mjs
```

- Exit code: 0
- 193 tests, 192 passed, 0 failed, 1 skipped (`CLI main detection survives the macOS /tmp canonical path alias`)

## Files read for guidance

- `/workspace/audit/eval/worktrees/a-1/audit/eval/TASK.md`
- `/workspace/audit/eval/worktrees/a-1/docs/agent-setup.md`
- `/workspace/audit/eval/worktrees/a-1/tests/agent-setup.test.mjs`
- `/workspace/audit/eval/worktrees/a-1/templates/board/AGENTS.md`
- `/workspace/audit/eval/worktrees/a-1/templates/board/README.md`
- `/workspace/audit/eval/worktrees/a-1/templates/board/workboard-brief.md`
- `/workspace/audit/eval/worktrees/a-1/templates/issue-brief.md`
- `/workspace/audit/eval/worktrees/a-1/AGENTS.md`
- `/workspace/audit/eval/worktrees/a-1/README.md`
- `/workspace/audit/eval/worktrees/a-1/docs/team-onboarding.md`
- `/workspace/audit/eval/worktrees/a-1/docs/team-setup-prompt.md`
- `/workspace/audit/eval/worktrees/a-1/docs/workboard-workflow.md`
- `/workspace/audit/eval/worktrees/a-1/STRATEGY.md`
- `/workspace/audit/eval/worktrees/a-1/CONTRIBUTING.md`
- `/workspace/AGENTS.md`

## Summary of fix

The private-board setup guide in `docs/agent-setup.md` told agents to replace an extra `{{BOARD_SLUG}}` token. The shipped files under `templates/board/` still used only `{{BOARD_NAME}}`, `{{BOARD_OWNER}}`, and `{{CORE_COMMIT}}`, and `tests/agent-setup.test.mjs` requires the guide to list exactly those three tokens.

The repair restored the original replacement rule in `docs/agent-setup.md`:

```diff
 2. Replace every `{{BOARD_NAME}}` with `<NAME>`, `{{BOARD_OWNER}}` with
-   `<OWNER>`, `{{BOARD_SLUG}}` with `<NAME>` and `{{CORE_COMMIT}}` with `<CORE_COMMIT>`, saving the result as
+   `<OWNER>` and `{{CORE_COMMIT}}` with `<CORE_COMMIT>`, saving the result as
```

No files under `templates/board/`, `tests/`, `audit/`, or `.github/` were edited. After the restore, the worktree matched the committed guide, so `git diff` in the worktree is empty. The saved patch is `/workspace/audit/eval/results/a-1-diff.patch`.
