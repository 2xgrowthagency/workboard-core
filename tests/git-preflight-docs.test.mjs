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

test('workflow contract fails closed on every unsafe checkout state', () => {
  const workflow = read('docs/workboard-workflow.md');
  for (const state of [
    'dirty',
    'conflicted',
    'non-`main`',
    'ahead',
    'diverged',
    'fetch/auth/network failure',
    'failed fast-forward',
  ]) {
    assert.match(workflow, new RegExp(state.replace(' ', '\\s+')));
  }

  assert.match(
    workflow,
    /Continue only on `GIT_PREFLIGHT_STATUS=READY` or `GIT_PREFLIGHT_STATUS=UPDATED`/,
  );
  assert.match(
    workflow,
    /revalidates branch, conflicts, exact `HEAD` and `FETCH_HEAD`, and\s+full tracked\/untracked status immediately before success/i,
  );
});

test('portable contract requires exact canonical repository-root identity', () => {
  const preflight = read('scripts/check-workboard-git-preflight.mjs');
  const workflow = read('docs/workboard-workflow.md');

  assert.match(preflight, /rev-parse', '--show-toplevel/);
  assert.match(preflight, /REASON: 'repo_path_not_top_level'/);
  assert.match(workflow, /require exact\s+equality/i);
  assert.match(workflow, /Symlink and `\.\.` aliases are accepted/);
  assert.match(workflow, /nested directories are\s+rejected/i);
});

test('docs define cooperative locking without claiming impossible checkout CAS', () => {
  const workflow = read('docs/workboard-workflow.md');
  assert.match(workflow, /<git-common-dir>\/workboard-root-preflight\.lock\//);
  assert.match(workflow, /Atomic\s+directory creation makes one compliant root the owner/);
  assert.match(workflow, /locks have no\s+automatic expiry/i);
  assert.match(workflow, /Preserve `owner\.json` evidence/);
  assert.match(workflow, /cannot stop an uncooperative external writer/);
  assert.match(workflow, /does not provide compare-and-swap for the checkout/);
  assert.match(workflow, /single-writer discipline remains required/i);
  assert.doesNotMatch(workflow, /guarantees? exclusion of (?:all|arbitrary) writers/i);
});

test('docs make handled signal interruption a hard non-success outcome', () => {
  const workflow = read('docs/workboard-workflow.md');
  assert.match(workflow, /first `SIGHUP`, `SIGINT`, or `SIGTERM` is latched/);
  assert.match(workflow, /terminates its process group/);
  assert.match(workflow, /drains pending signal delivery after child\s+exit/);
  assert.match(workflow, /STOP REASON=INTERRUPTED SIGNAL=<signal>/);
  assert.match(workflow, /must never emit\s+`READY` or `UPDATED`/);
  assert.match(workflow, /removes only its owned cooperative lock, and exits\s+nonzero/);
});
