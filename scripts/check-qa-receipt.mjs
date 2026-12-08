#!/usr/bin/env node

import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const FULL_SHA = /^[0-9a-f]{40}$/;
const HEADER_CANDIDATE = /^NON-AUTHOR QA\b/;
const STRICT_HEADER = /^NON-AUTHOR QA ([0-9a-f]{40}): (PASS|FAIL|BLOCKED)$/;
const VERIFIER_LABEL = /^verifier\s*:\s*(.*)$/i;
const PLACEHOLDER = /^<[^>]+>$|^TBD$|^TODO$|^N\/A$|^unknown$/i;
const VALID_VERDICTS = new Set(['PASS', 'FAIL', 'BLOCKED']);
const CLI_FLAGS = new Set([
  'receipt-file',
  'text',
  'expected-head',
  'author',
  'expected-verdict',
]);

function encode(value) {
  return encodeURIComponent(String(value || 'none'));
}

function normalizeIdentity(value) {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function parseQaReceipt(source) {
  if (typeof source !== 'string') {
    return { valid: false, errors: ['receipt text must be a string'] };
  }

  const lines = source.split(/\r?\n/);
  const errors = [];
  const matches = [];

  for (let index = 0; index < lines.length; index += 1) {
    const trimmed = lines[index].trim();
    if (!HEADER_CANDIDATE.test(trimmed)) continue;

    const match = trimmed.match(STRICT_HEADER);
    if (!match) {
      errors.push(
        `malformed NON-AUTHOR QA line at line ${index + 1}: expected exact 40-character lowercase SHA and PASS|FAIL|BLOCKED verdict`,
      );
      continue;
    }

    const [, head, verdict] = match;
    const verifierLine = lines[index + 1];
    const rawVerifier = typeof verifierLine === 'string' ? verifierLine.trim() : '';
    const labeled = rawVerifier.match(VERIFIER_LABEL);
    const verifier = labeled ? labeled[1].trim() : rawVerifier;
    if (!verifier || HEADER_CANDIDATE.test(verifier) || PLACEHOLDER.test(verifier)) {
      errors.push(
        `missing or placeholder verifier identity on line ${index + 2} immediately following NON-AUTHOR QA header`,
      );
      continue;
    }

    matches.push({ head, verdict, verifier, line: index + 1 });
  }

  if (errors.length > 0) return { valid: false, errors };
  if (matches.length === 0) {
    return { valid: false, errors: ['missing NON-AUTHOR QA <40-char head SHA>: <PASS|FAIL|BLOCKED> line'] };
  }
  if (matches.length > 1) {
    return { valid: false, errors: ['multiple NON-AUTHOR QA lines found; receipt must contain exactly one verdict'] };
  }

  return { valid: true, errors: [], receipt: matches[0] };
}

export function validateQaReceipt({
  text,
  expectedHead,
  author = null,
  expectedVerdict = null,
}) {
  const errors = [];
  if (typeof expectedHead !== 'string' || !FULL_SHA.test(expectedHead)) {
    errors.push('expectedHead must be a lowercase 40-character commit SHA');
  }
  if (expectedVerdict !== null && !VALID_VERDICTS.has(expectedVerdict)) {
    errors.push('expectedVerdict must be PASS, FAIL, or BLOCKED');
  }

  const parsed = parseQaReceipt(text);
  if (!parsed.valid) {
    return { valid: false, errors: [...errors, ...parsed.errors], receipt: null };
  }

  const { receipt } = parsed;
  if (errors.length === 0 && receipt.head !== expectedHead) {
    errors.push(`stale or mismatched QA head: receipt=${receipt.head} expected=${expectedHead}`);
  }
  if (expectedVerdict !== null && receipt.verdict !== expectedVerdict) {
    errors.push(`unexpected QA verdict: receipt=${receipt.verdict} expected=${expectedVerdict}`);
  }
  if (author !== null) {
    const normalizedAuthor = normalizeIdentity(author);
    if (!normalizedAuthor) {
      errors.push('author must be a non-empty string when provided');
    } else if (normalizeIdentity(receipt.verifier) === normalizedAuthor) {
      errors.push('non-author QA violation: verifier identity matches author identity');
    }
  }

  return { valid: errors.length === 0, errors, receipt };
}

function parseArgs(argv) {
  const options = {};
  for (let index = 0; index < argv.length; index += 2) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (!flag?.startsWith('--')) throw new Error(`invalid option: ${flag || '<empty>'}`);
    const name = flag.slice(2);
    if (!CLI_FLAGS.has(name)) throw new Error(`unknown option: --${name}`);
    if (Object.hasOwn(options, name)) throw new Error(`duplicate option: --${name}`);
    if (value === undefined || value.startsWith('--')) throw new Error(`missing value for --${name}`);
    options[name] = value;
  }

  if (!options['expected-head']) throw new Error('missing required option: --expected-head');
  if (Boolean(options['receipt-file']) === Boolean(options.text)) {
    throw new Error('provide exactly one of --receipt-file or --text');
  }
  return options;
}

function readReceiptFile(filePath) {
  const resolved = resolve(filePath);
  const stat = lstatSync(resolved);
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new Error('receipt file must be a regular non-symlink file');
  }
  return readFileSync(resolved, 'utf8');
}

function main() {
  try {
    const options = parseArgs(process.argv.slice(2));
    const text = options['receipt-file'] ? readReceiptFile(options['receipt-file']) : options.text;
    const result = validateQaReceipt({
      text,
      expectedHead: options['expected-head'],
      author: options.author ?? null,
      expectedVerdict: options['expected-verdict'] ?? null,
    });
    if (!result.valid) {
      console.error(`QA_RECEIPT_STATUS=REJECTED REASON=${encode(result.errors.join('; '))}`);
      process.exitCode = 1;
      return;
    }
    console.log(
      `QA_RECEIPT_STATUS=VALID VERDICT=${result.receipt.verdict} ` +
      `HEAD=${result.receipt.head} VERIFIER=${encode(result.receipt.verifier)}`,
    );
  } catch (error) {
    console.error(`QA_RECEIPT_STATUS=CHECK_FAILED REASON=${encode(error.message)}`);
    process.exitCode = 2;
  }
}

export function isMainModule(argvEntry = process.argv[1], moduleUrl = import.meta.url) {
  if (!argvEntry) return false;
  try {
    return realpathSync(resolve(argvEntry)) === realpathSync(fileURLToPath(moduleUrl));
  } catch {
    return false;
  }
}

if (isMainModule()) main();
