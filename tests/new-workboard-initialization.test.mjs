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

const readme = read('README.md');
const agents = read('AGENTS.md');
const workflow = read('docs/workboard-workflow.md');
const guide = read('docs/new-workboard-initialization.md');
const onboarding = read('docs/team-onboarding.md');
const briefTemplate = read('templates/issue-brief.md');
const operatorTemplate = read('templates/local-operator-setup.md');

test('README links STRATEGY.md and AGENTS.md stays within 150-500 words', () => {
  assert.match(readme, /\[STRATEGY\.md\]\(STRATEGY\.md\)/);

  const words = agents.trim().split(/\s+/).length;
  assert.ok(words >= 150 && words <= 500, `AGENTS.md word count must be 150-500, got ${words}`);
});

test('live protocol documents six roles without private identities', () => {
  for (const role of [
    'Operator',
    'Outer loop / intake',
    'Firstmate',
    'Builder',
    'Non-author verifier',
    'Merger',
  ]) {
    assert.ok(workflow.includes(`| **${role}`), `workflow must document role: ${role}`);
  }

  for (const [name, content] of [
    ['README.md', readme],
    ['docs/workboard-workflow.md', workflow],
    ['docs/new-workboard-initialization.md', guide],
    ['docs/team-onboarding.md', onboarding],
  ]) {
    assert.doesNotMatch(
      content,
      /\b(?:Orion|Zaid|Zain|Dennis|Donna|Clara|Ellie|Tracy|Jun)\b/,
      `${name} must stay adopter-neutral`,
    );
  }
});

test('setup covers standing holds, the no-write smoke receipt and brief fields', () => {
  assert.match(guide, /harmless\s+no-write `scout` brief/);
  assert.match(guide, /SMOKE_TEST_OK/);
  assert.match(briefTemplate, /BRIEF ID:/);
  assert.match(briefTemplate, /NON-AUTHOR QA <full 40-char head SHA>: PASS\n   Verifier: <verifier identity>/);
  assert.match(workflow, /QA-only scouts reviewing an existing target\s+PR may name that target PR's `Merger`/);
  assert.match(operatorTemplate, /Standing Holds and Exceptions/);
});

test('manual onboarding needs no local runtime and defines when onboarding is complete', () => {
  assert.match(onboarding, /no local Node\.js, shell, or supervisor setup required/i);
  assert.match(onboarding, /^## Exit Criteria$/m);
});
