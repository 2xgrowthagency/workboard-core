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

const surfaces = [
  'README.md',
  'docs/workboard-workflow.md',
  'docs/new-workboard-initialization.md',
  'docs/known-issues-and-recovery.md',
].map((path) => [path, read(path)]);

test('portable surfaces name Git preflight and avoid recommending generic pull', () => {
  for (const [path, contents] of surfaces) {
    assert.ok(
      contents.includes('check-workboard-git-preflight.mjs'),
      `${path} must name the Git preflight`,
    );
    assert.doesNotMatch(contents, /git pull(?:\s|`)/, `${path} must not recommend generic pull`);
  }
});

test('workflow contract continues only on a READY or UPDATED preflight status', () => {
  const workflow = read('docs/workboard-workflow.md');
  assert.match(
    workflow,
    /Continue only on `GIT_PREFLIGHT_STATUS=READY` or `GIT_PREFLIGHT_STATUS=UPDATED`/,
  );
});

test('docs define cooperative locking without claiming impossible checkout CAS', () => {
  const workflow = read('docs/workboard-workflow.md');
  assert.match(workflow, /<git-common-dir>\/workboard-root-preflight\.lock\//);
  assert.match(workflow, /owner\.json/);
  assert.match(workflow, /cannot stop an uncooperative external writer/);
  assert.match(workflow, /does not provide compare-and-swap for the checkout/);
  assert.match(workflow, /single-writer discipline remains required/i);
  assert.doesNotMatch(workflow, /guarantees? exclusion of (?:all|arbitrary) writers/i);
});

test('docs make handled signal interruption a hard non-success outcome', () => {
  const workflow = read('docs/workboard-workflow.md');
  assert.match(workflow, /STOP REASON=INTERRUPTED SIGNAL=<signal>/);
});
