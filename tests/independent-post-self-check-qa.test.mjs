#!/usr/bin/env node

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { validateQaReceipt } from '../scripts/check-qa-receipt.mjs';
import { fileURLToPath } from 'node:url';

function read(relativePath) {
  return readFileSync(
    fileURLToPath(new URL(`../${relativePath}`, import.meta.url)),
    'utf8',
  );
}

const rule = read('docs/independent-post-self-check-qa.md');
const workflow = read('docs/workboard-workflow.md');
const gate = read('docs/github-codex-review-gate.md');
const brief = read('templates/issue-brief.md');
const initialization = read('docs/new-workboard-initialization.md');

test('defines builder self-check before one independent run against the exact head', () => {
  assert.match(rule, /Builder validation and self-check/i);
  assert.match(rule, /repository's normal validation/i);
  assert.match(rule, /After the self-check passes/i);
  assert.match(rule, /exactly one fresh verifier run against that exact\s+head/i);
  assert.match(rule, /ticket'?s acceptance criteria/i);
  assert.match(rule, /does not modify code, push commits, publish artifacts, approve a merge, or\s+merge/i);
});

test('binds one decision per repository, pull request, and full head and expires on any new commit', () => {
  assert.match(rule, /One decision per repository, pull request, and full head SHA/i);
  assert.match(rule, /full 40-character\s+lowercase/i);
  assert.match(rule, /Record the expected head\s+and the observed head/i);
  assert.match(rule, /Any push that changes the head[\s\S]*expires the verdict/i);
  assert.match(rule, /A verdict from an older head is historical\s+evidence only/i);
  assert.match(rule, /Fail closed on a mismatch/i);
});

test('pilot brief must opt in to the existing QA step on every route', () => {
  assert.match(rule, /Opt in explicitly on the brief\. This is the existing non-author QA step,/);
  for (const surface of [workflow, gate, brief, initialization]) {
    const text = surface.replace(/\s+/g, ' ');
    assert.match(text, /existing non-author QA step/);
    assert.match(text, /High-stakes work requires a different model family on every route/);
  }
});

test('pilot recovery cannot reopen a final verdict or reset the per-head limit', () => {
  const text = rule.replace(/\s+/g, ' ');
  assert.ok(text.includes('`PASS` and `FAIL` are final for that head.'));
  assert.ok(text.includes('Allow one recovery in total on that head, only after clearing the named blocker or if the first attempt produced no verdict. Record both attempts'));
  assert.ok(text.includes('Never retry after a `PASS` or `FAIL`.'));
});

test('pilot receipt example needs manual evidence beyond the header check', () => {
  const [observed, expected] = ['c987bf391bee3fbbe8763a080ec177f01bf5d090', 'b501b7ac9e3090361c9dccbb4822452d29def216'];
  const receipt = rule.split('```text')[1].split('```')[0].trim()
    .replaceAll('<full 40-char observed head SHA>', observed)
    .replace('<full 40-char expected head SHA>', expected)
    .replace('<verifier identity>', 'independent QA');
  assert.deepEqual(receipt.split('\n').map(line => line.trim()).slice(2), [
    `Expected head: ${expected}`, `Observed head: ${observed}`,
  ]);
  const check = expectedHead => validateQaReceipt({ text: receipt, expectedHead, expectedVerdict: 'PASS' });
  assert.equal(check(observed).valid, true);
  assert.equal(check(expected).valid, false);
  const text = rule.replace(/\s+/g, ' ');
  assert.ok(text.includes('Never substitute the expected head.'));
  assert.ok(text.includes('It does not check the expected and observed fields, comment formatting or checkout.'));
  assert.ok(text.includes('Reuse an existing advisory head check if available. Otherwise compare by hand.'));
  assert.ok(text.includes('Do not add a competing gate.'));
});

test('fallback uses a fresh non-author session and a pass is never merge authority', () => {
  assert.match(rule, /fresh non-author session on another model in an isolated environment/i);
  assert.match(rule, /A pass is never merge authority/i);
  assert.match(rule, /High-stakes changes need a verifier from a different model family than\s+the\s+author/i);
  assert.match(rule, /authentication, payments, data migrations,\s+destructive operations, credentials, production configuration/i);
  assert.match(rule, /record `BLOCKED` and escalate/i);
});

test('includes a rollout checklist and states what remains unproven', () => {
  assert.match(rule, /## Rollout Checklist/);
  assert.match(rule, /Pick one repository and one pull request for the pilot/);
  assert.match(rule, /Review the pilot evidence before widening/i);
  assert.match(rule, /## What Remains Unproven/);
  assert.match(rule, /no\s+completed live pilot has proven it yet/i);
});

test('is linked from the live protocol, gate, brief template, and initialization surfaces', () => {
  for (const [name, contents] of [
    ['docs/workboard-workflow.md', workflow],
    ['docs/github-codex-review-gate.md', gate],
    ['templates/issue-brief.md', brief],
    ['docs/new-workboard-initialization.md', initialization],
  ]) {
    assert.match(contents, /independent-post-self-check-qa\.md/i, `${name} must link the rule`);
  }
  assert.match(workflow, /one recorded recovery in\s+total/i);
  assert.match(workflow, /A `PASS` is verification evidence, not merge authority/i);
  assert.match(brief, /expected and observed full head/i);
  assert.match(initialization, /pilot rule is not\s+required for every adopter/i);
});

test('stays tool-neutral and free of private state, credentials, and spend figures', () => {
  assert.doesNotMatch(rule, /\b(?:codex|claude|copilot|gemini|openai|anthropic|grok)\b/i);
  assert.doesNotMatch(rule, /\/Users\/|\/home\/|[A-Za-z]:\\/);
  assert.doesNotMatch(rule, /\bghp_|\bBearer\s+[A-Za-z0-9]|api[_-]?key\s*[:=]/i);
  assert.doesNotMatch(rule, /\$\s?\d/);
  assert.match(rule, /No requirement that every adopter run a managed cloud environment/i);
});
