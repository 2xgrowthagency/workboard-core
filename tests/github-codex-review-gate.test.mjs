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
});

test('hosted review requires a run and evidence to clear findings', () => {
  assert.match(gate, /Absence of a run is not success/i);
  assert.match(gate, /valid finding cannot transition to `clear` without\s+a fixing commit and a new hosted review/i);
  assert.match(gate, /Invalid findings require a concrete reason tied to code, tests, or a documented\s+contract/i);
  assert.match(gate, /Do not dismiss a finding merely because local tests pass/i);
});
