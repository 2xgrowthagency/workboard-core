#!/usr/bin/env bash
# prepare-worktree.sh <A|B|C> <replicate:1-3>
set -euo pipefail
COND="${1:?}"
REP="${2:?}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WT="$ROOT/audit/eval/worktrees/${COND,,}-${REP}"
rm -rf "$WT"
git -C "$ROOT" worktree add --detach "$WT" HEAD
cd "$WT"
git checkout -B "eval-${COND,,}-${REP}"
node audit/eval/apply-condition.mjs "$COND" --repo "$WT"
node audit/eval/seed-bug.mjs --repo "$WT"
echo "Prepared $WT (condition $COND replicate $REP)"
if node --test tests/agent-setup.test.mjs 2>/dev/null; then
  echo "ERROR: agent-setup tests should fail before replicate runs" >&2
  exit 1
fi