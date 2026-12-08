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
const strategy = read('STRATEGY.md');
const agents = read('AGENTS.md');
const workflow = read('docs/workboard-workflow.md');
const guide = read('docs/new-workboard-initialization.md');
const onboarding = read('docs/team-onboarding.md');
const briefTemplate = read('templates/issue-brief.md');
const operatorTemplate = read('templates/local-operator-setup.md');
const initializationRecord = read('templates/workboard-initialization-record.md');

test('README links STRATEGY.md and AGENTS.md stays within 150-500 words', () => {
  assert.match(readme, /\[STRATEGY\.md\]\(STRATEGY\.md\)/);
  assert.match(strategy, /^## Vision$/m);
  assert.match(strategy, /^### What done looks like$/m);
  assert.match(strategy, /^### Scope$/m);

  const words = agents.trim().split(/\s+/).length;
  assert.ok(words >= 150 && words <= 500, `AGENTS.md word count must be 150-500, got ${words}`);
});

test('live protocol defines the three-layer split and six roles without private identities', () => {
  assert.match(workflow, /2x-agent-os/);
  assert.match(workflow, /workboard-core/);
  assert.match(workflow, /<operator>-workboard/);
  for (const role of [
    'Operator',
    'Outer loop / intake',
    'Firstmate',
    'Builder',
    'Non-author verifier',
    'Merger',
  ]) {
    assert.ok(workflow.includes(role), `workflow must document role: ${role}`);
  }

  for (const [name, content] of [
    ['README.md', readme],
    ['STRATEGY.md', strategy],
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

test('initialization guide uses an independent private repository with auditable Core ancestry', () => {
  assert.match(guide, /Create a new private repository per operator/);
  assert.match(guide, /Fork ancestry is not required/);
  assert.match(guide, /git remote rename origin core/);
  assert.match(guide, /check-workboard-capabilities\.mjs/);
  assert.match(guide, /templates\/issue-brief\.md/);
});

test('first supervised brief is a bounded no-write smoke test with receipt proof', () => {
  assert.match(guide, /harmless\s+no-write `scout` brief/);
  assert.match(guide, /SMOKE_TEST_OK/);
  assert.match(guide, /does not\s+spawn a duplicate worker/);
  assert.match(initializationRecord, /Initial No-Write Smoke Brief/);
  assert.match(initializationRecord, /SMOKE_TEST_OK/);
  assert.match(briefTemplate, /BRIEF ID:/);
  assert.match(briefTemplate, /NON-AUTHOR QA <full 40-char head SHA>: PASS\n   Verifier: <verifier identity>/);
  assert.match(briefTemplate, /QA-only `scout` reviewing an\nexisting target PR/);
  assert.match(workflow, /QA-only scouts reviewing an existing target\s+PR may name that target PR's `Merger`/);
  assert.match(operatorTemplate, /Standing Holds and Exceptions/);
});

test('team onboarding supports both lightweight manual and supervised operator lanes', () => {
  assert.match(onboarding, /Manual issue board/);
  assert.match(onboarding, /Supervised board/);
  assert.match(onboarding, /no local Node\.js, shell, or supervisor setup required/i);
  assert.match(onboarding, /Keep automated dispatch disabled during onboarding/);
  assert.match(onboarding, /Exit Criteria/);
});
