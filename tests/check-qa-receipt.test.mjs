#!/usr/bin/env node

import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  parseQaReceipt,
  validateQaReceipt,
} from '../scripts/check-qa-receipt.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const script = join(root, 'scripts/check-qa-receipt.mjs');
const HEAD = 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2';
const OTHER_HEAD = '0000000000000000000000000000000000000001';

test('accepts valid PASS, FAIL, and BLOCKED exact-head receipts with named verifier', () => {
  for (const verdict of ['PASS', 'FAIL', 'BLOCKED']) {
    const text = `Reviewed diff and test suite.\n\nNON-AUTHOR QA ${HEAD}: ${verdict}\nverifier-agent\n`;
    const parsed = parseQaReceipt(text);
    assert.equal(parsed.valid, true, parsed.errors.join('\n'));
    assert.deepEqual(parsed.receipt, {
      head: HEAD,
      verdict,
      verifier: 'verifier-agent',
      line: 3,
    });

    const validated = validateQaReceipt({
      text,
      expectedHead: HEAD,
      author: 'builder-agent',
      expectedVerdict: verdict,
    });
    assert.equal(validated.valid, true, validated.errors.join('\n'));
  }
});

test('rejects stale or mismatched commit SHA', () => {
  const text = `NON-AUTHOR QA ${OTHER_HEAD}: PASS\nverifier-agent\n`;
  const result = validateQaReceipt({
    text,
    expectedHead: HEAD,
    author: 'builder-agent',
    expectedVerdict: 'PASS',
  });
  assert.equal(result.valid, false);
  assert.match(result.errors.join('; '), /stale or mismatched QA head/);
});

test('rejects abbreviated SHA, uppercase SHA, or unknown verdict', () => {
  for (const line of [
    `NON-AUTHOR QA ${HEAD.slice(0, 7)}: PASS`,
    `NON-AUTHOR QA ${HEAD.toUpperCase()}: PASS`,
    `NON-AUTHOR QA ${HEAD}: APPROVED`,
  ]) {
    const result = parseQaReceipt(`${line}\nverifier-agent\n`);
    assert.equal(result.valid, false, line);
    assert.match(result.errors.join('; '), /malformed NON-AUTHOR QA line/);
  }
});

test('extracts verifier name after Verifier: label in real two-line receipts', () => {
  const realFailComment = `NON-AUTHOR QA ${HEAD}: FAIL\nVerifier: Sales\n`;
  const parsed = parseQaReceipt(realFailComment);
  assert.equal(parsed.valid, true, parsed.errors.join('\n'));
  assert.deepEqual(parsed.receipt, {
    head: HEAD,
    verdict: 'FAIL',
    verifier: 'Sales',
    line: 1,
  });

  const selfCheck = validateQaReceipt({
    text: realFailComment,
    expectedHead: HEAD,
    author: 'Sales',
    expectedVerdict: 'FAIL',
  });
  assert.equal(selfCheck.valid, false);
  assert.match(selfCheck.errors.join('; '), /non-author QA violation/);

  const cliFail = spawnSync(
    process.execPath,
    [
      script,
      '--text', realFailComment,
      '--expected-head', HEAD,
      '--author', 'Builder',
      '--expected-verdict', 'FAIL',
    ],
    { encoding: 'utf8' },
  );
  assert.equal(cliFail.status, 0, cliFail.stderr);
  assert.equal(
    cliFail.stdout.trim(),
    `QA_RECEIPT_STATUS=VALID VERDICT=FAIL HEAD=${HEAD} VERIFIER=Sales`,
  );

  const multiWord = `NON-AUTHOR QA ${HEAD}: PASS\nverifier:   QA Reviewer Team  \n`;
  const cliMulti = spawnSync(
    process.execPath,
    [
      script,
      '--text', multiWord,
      '--expected-head', HEAD,
      '--author', 'QA Reviewer Team',
    ],
    { encoding: 'utf8' },
  );
  assert.equal(cliMulti.status, 1);
  assert.match(cliMulti.stderr, /non-author%20QA%20violation/);
});

test('rejects missing or placeholder verifier on the next line', () => {
  for (const text of [
    `NON-AUTHOR QA ${HEAD}: PASS`,
    `NON-AUTHOR QA ${HEAD}: PASS\n\nverifier-agent\n`,
    `NON-AUTHOR QA ${HEAD}: PASS\n<verifier>\n`,
    `NON-AUTHOR QA ${HEAD}: PASS\nTBD\n`,
    `NON-AUTHOR QA ${HEAD}: PASS\nVerifier:\n`,
    `NON-AUTHOR QA ${HEAD}: PASS\nVerifier:   \n`,
    `NON-AUTHOR QA ${HEAD}: PASS\nVerifier: <verifier>\n`,
    `NON-AUTHOR QA ${HEAD}: PASS\nVerifier: TBD\n`,
  ]) {
    const result = parseQaReceipt(text);
    assert.equal(result.valid, false, text);
    assert.match(result.errors.join('; '), /missing or placeholder verifier identity/);
  }
});

test('rejects multiple NON-AUTHOR QA lines in one receipt', () => {
  const text = [
    `NON-AUTHOR QA ${OTHER_HEAD}: FAIL`,
    'verifier-a',
    `NON-AUTHOR QA ${HEAD}: PASS`,
    'verifier-b',
  ].join('\n');
  const result = parseQaReceipt(text);
  assert.equal(result.valid, false);
  assert.match(result.errors.join('; '), /multiple NON-AUTHOR QA lines/);
});

test('rejects author self-verification regardless of casing or extra spaces', () => {
  const text = `NON-AUTHOR QA ${HEAD}: PASS\n  Builder  Agent \n`;
  const result = validateQaReceipt({
    text,
    expectedHead: HEAD,
    author: 'builder agent',
    expectedVerdict: 'PASS',
  });
  assert.equal(result.valid, false);
  assert.match(result.errors.join('; '), /non-author QA violation/);
});

test('CLI validates file and inline receipts and fails closed on symlinks or bad args', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'qa-receipt-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const receiptPath = join(dir, 'receipt.txt');
  writeFileSync(receiptPath, `NON-AUTHOR QA ${HEAD}: PASS\nindependent-verifier\n`);

  const ok = spawnSync(
    process.execPath,
    [
      script,
      '--receipt-file', receiptPath,
      '--expected-head', HEAD,
      '--author', 'builder-worker',
      '--expected-verdict', 'PASS',
    ],
    { encoding: 'utf8' },
  );
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(
    ok.stdout.trim(),
    new RegExp(`^QA_RECEIPT_STATUS=VALID VERDICT=PASS HEAD=${HEAD} VERIFIER=independent-verifier$`),
  );

  const rejected = spawnSync(
    process.execPath,
    [
      script,
      '--text', `NON-AUTHOR QA ${HEAD}: FAIL\nindependent-verifier`,
      '--expected-head', HEAD,
      '--expected-verdict', 'PASS',
    ],
    { encoding: 'utf8' },
  );
  assert.equal(rejected.status, 1);
  assert.match(rejected.stderr, /^QA_RECEIPT_STATUS=REJECTED /);

  const linkPath = join(dir, 'link.txt');
  symlinkSync(receiptPath, linkPath);
  const sym = spawnSync(
    process.execPath,
    [script, '--receipt-file', linkPath, '--expected-head', HEAD],
    { encoding: 'utf8' },
  );
  assert.equal(sym.status, 2);
  assert.match(sym.stderr, /^QA_RECEIPT_STATUS=CHECK_FAILED /);

  const badArgs = spawnSync(process.execPath, [script, '--expected-head', HEAD], { encoding: 'utf8' });
  assert.equal(badArgs.status, 2);
  assert.match(badArgs.stderr, /^QA_RECEIPT_STATUS=CHECK_FAILED /);
});

test('importing check-qa-receipt has no CLI side effects', () => {
  const result = spawnSync(
    process.execPath,
    ['--input-type=module', '--eval', `await import(${JSON.stringify(pathToFileURL(script).href)})`],
    { encoding: 'utf8' },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, '');
});
