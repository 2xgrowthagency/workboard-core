#!/usr/bin/env node

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

function read(relativePath) {
  return readFileSync(
    fileURLToPath(new URL(`../${relativePath}`, import.meta.url)),
    'utf8',
  );
}

const gate = read('docs/github-codex-review-gate.md');
const surfaces = [
  'README.md',
  'docs/workboard-workflow.md',
  'docs/intake-guide.md',
  'docs/known-issues-and-recovery.md',
].map((path) => [path, read(path)]);

test('exact-head review and QA gate is linked across live operating surfaces', () => {
  for (const [path, contents] of surfaces) {
    assert.match(contents, /github-codex-review-gate\.md/i, `${path} must link the exact-head gate`);
  }
  assert.match(gate, /NON-AUTHOR QA <full 40-char lowercase head SHA>: PASS/);
  assert.match(gate, /scripts\/check-qa-receipt\.mjs/);
  assert.match(gate, /review or QA result from an older head is historical evidence only/i);
  assert.match(gate, /GitHub mergeability alone is insufficient/i);
});

test('pending and unresolved hosted findings prevent merge when required', () => {
  assert.match(gate, /`pending`, `findings`, and\s+`blocked` all prevent merge/i);
  assert.match(gate, /Absence of a run is not success/i);
  assert.match(gate, /Every hosted-review finding is fixed and re-reviewed[\s\S]*or\s+rejected with durable evidence/i);
  assert.match(gate, /Required GitHub checks are complete and successful/i);
  assert.match(gate, /transition from `findings` to `clear`[\s\S]*every item invalid or already resolved/i);
  assert.match(gate, /valid finding cannot transition to `clear` without\s+a fixing commit and a new hosted review/i);
});

test('valid findings return to the builder while QA stays read-only', () => {
  assert.match(gate, /Do not let the QA verifier modify product code/i);
  assert.match(gate, /routes valid rework back to the builder/i);
  assert.match(gate, /Invalid findings require a concrete reason tied to code, tests, or a documented\s+contract/i);
  assert.match(gate, /Do not dismiss a finding merely because local tests pass/i);
});

test('every fixing commit invalidates both prior clearances', () => {
  assert.match(gate, /invalidates both the previous independent QA verdict and any previous\s+GitHub-hosted review clearance/i);
  assert.match(gate, /both gates must rerun against the new head/i);
  assert.match(gate, /do not\s+reuse a prior `PASS` after the head changes/i);
});
