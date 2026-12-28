#!/usr/bin/env node

import { lstatSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  isMainModule,
  parseJsonWithoutDuplicateKeys as parseJSON,
} from './check-workboard-capabilities.mjs';

const FULL_SHA = /^[0-9a-f]{40}$/;
const HEADER_CANDIDATE = /^OWNER ACCEPT\b/i;
const STRICT_HEADER = /^OWNER ACCEPT ([0-9a-f]{40}): (ACCEPT|REVOKE|DECLINE)$/;
const FIELD_LINE = /^([A-Za-z]+)\s*:\s*(.*)$/;
const PLACEHOLDER = /^<[^>]+>$|^TBD$|^TODO$|^N\/A$|^unknown$|^none$/i;
const PLACEHOLDER_LOGINS = new Set(['none', 'unknown', 'tbd', 'todo', 'n/a', 'null']);
const ALLOWED_FIELDS = new Set(['board', 'base', 'pr', 'release', 'owner']);
const DISALLOWED_CHANNELS = new Set([
  'github-comment',
  'github-review',
  'github-pr',
  'posting-token',
  'pr-body',
  'token',
  'automated',
  'bot',
]);
const CLI_FLAGS = new Set([
  'receipt-file',
  'text',
  'board',
  'base',
  'pr',
  'release',
  'expected-head',
  'owner',
  'actor',
  'actor-type',
  'via-app',
  'shared-login',
  'confirmation-file',
]);

function encode(value) {
  return encodeURIComponent(String(value || 'none'));
}

export function boardScope(value) {
  return (
    typeof value === 'string' &&
    /^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9_.-]+$/.test(value) &&
    !['.', '..'].includes(value.split('/')[1])
  );
}

export function humanLogin(value) {
  return (
    typeof value === 'string' &&
    /^[A-Za-z0-9](?:[A-Za-z0-9_-]{0,37}[A-Za-z0-9])?$/.test(value) &&
    !value.includes('--') &&
    !PLACEHOLDER_LOGINS.has(value.toLowerCase())
  );
}

export function parseOwnerAcceptance(source) {
  if (typeof source !== 'string') {
    return { valid: false, errors: ['receipt text must be a string'], receipt: null };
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
        `malformed OWNER ACCEPT line at line ${index + 1}: expected exact 40-character lowercase SHA and ACCEPT|REVOKE|DECLINE decision`,
      );
      continue;
    }

    const [, head, decision] = match;
    const fields = {};
    let cursor = index + 1;

    while (cursor < lines.length) {
      const raw = lines[cursor].trim();
      if (!raw) break;
      if (HEADER_CANDIDATE.test(raw)) break;
      const fieldMatch = raw.match(FIELD_LINE);
      if (!fieldMatch) break;

      const key = fieldMatch[1].toLowerCase();
      const value = fieldMatch[2].trim();
      if (!ALLOWED_FIELDS.has(key)) {
        errors.push(`unknown owner acceptance field on line ${cursor + 1}: ${fieldMatch[1]}`);
        cursor += 1;
        continue;
      }
      if (Object.hasOwn(fields, key)) {
        errors.push(`duplicate owner acceptance field on line ${cursor + 1}: ${key}`);
        cursor += 1;
        continue;
      }
      if (!value || PLACEHOLDER.test(value)) {
        errors.push(`missing or placeholder value for ${key} on line ${cursor + 1}`);
        cursor += 1;
        continue;
      }

      if (key === 'board') {
        if (!boardScope(value)) errors.push(`invalid board scope on line ${cursor + 1}`);
        else fields.board = value;
      } else if (key === 'base') {
        if (!FULL_SHA.test(value)) errors.push(`invalid base SHA on line ${cursor + 1}`);
        else fields.base = value;
      } else if (key === 'pr') {
        const prMatch = value.match(/^#([1-9]\d*)$/);
        const prNumber = prMatch ? Number(prMatch[1]) : NaN;
        if (!prMatch || !Number.isSafeInteger(prNumber)) {
          errors.push(`invalid PR number on line ${cursor + 1}: expected #<positive integer>`);
        } else {
          fields.pr = prNumber;
        }
      } else if (key === 'release') {
        if (!FULL_SHA.test(value)) errors.push(`invalid release SHA on line ${cursor + 1}`);
        else fields.release = value;
      } else if (key === 'owner') {
        if (!humanLogin(value)) errors.push(`invalid owner login on line ${cursor + 1}`);
        else fields.owner = value;
      }

      cursor += 1;
    }

    if (decision === 'ACCEPT') {
      for (const required of ALLOWED_FIELDS) {
        if (!Object.hasOwn(fields, required)) {
          errors.push(`missing required owner acceptance field: ${required}`);
        }
      }
    }

    matches.push({
      head,
      decision,
      board: fields.board ?? null,
      base: fields.base ?? null,
      pr: fields.pr ?? null,
      release: fields.release ?? null,
      owner: fields.owner ?? null,
      line: index + 1,
    });
  }

  if (errors.length > 0) return { valid: false, errors, receipt: null };
  if (matches.length === 0) {
    return {
      valid: false,
      errors: ['missing OWNER ACCEPT <40-char head SHA>: <ACCEPT|REVOKE|DECLINE> line'],
      receipt: null,
    };
  }
  if (matches.length > 1) {
    return {
      valid: false,
      errors: ['multiple OWNER ACCEPT lines found; receipt must contain exactly one decision'],
      receipt: null,
    };
  }

  return { valid: true, errors: [], receipt: matches[0] };
}

export function validateSeparateConfirmation({
  confirmation,
  expectedBoard,
  expectedBase,
  expectedPr,
  expectedRelease,
  expectedHead,
  expectedOwner,
}) {
  const errors = [];
  if (!confirmation || typeof confirmation !== 'object' || Array.isArray(confirmation)) {
    return { valid: false, errors: ['separate confirmation must be an object'] };
  }

  const expectedKeys = [
    'base',
    'board',
    'channel',
    'confirmed',
    'head',
    'owner',
    'pr',
    'release',
    'schema_version',
  ];
  if (Object.keys(confirmation).sort().join('|') !== expectedKeys.join('|')) {
    return { valid: false, errors: ['separate confirmation has missing or unknown fields'] };
  }

  if (confirmation.schema_version !== 1) errors.push('separate confirmation schema_version must be 1');
  if (confirmation.confirmed !== true) errors.push('separate confirmation must set confirmed to true');
  if (confirmation.board !== expectedBoard) errors.push('separate confirmation board mismatch');
  if (confirmation.base !== expectedBase) errors.push('separate confirmation base mismatch');
  if (confirmation.pr !== expectedPr) errors.push('separate confirmation PR mismatch');
  if (confirmation.release !== expectedRelease) errors.push('separate confirmation release mismatch');
  if (confirmation.head !== expectedHead) errors.push('separate confirmation head mismatch');
  if (
    !humanLogin(confirmation.owner) ||
    confirmation.owner.toLowerCase() !== expectedOwner.toLowerCase()
  ) {
    errors.push('separate confirmation owner mismatch');
  }

  const channel = typeof confirmation.channel === 'string' ? confirmation.channel.trim() : '';
  if (
    !channel ||
    PLACEHOLDER.test(channel) ||
    DISALLOWED_CHANNELS.has(channel.toLowerCase())
  ) {
    errors.push('separate confirmation requires an out-of-band human confirmation channel');
  }

  return { valid: errors.length === 0, errors };
}

export function evaluateOwnerConsent({
  expectedBoard,
  expectedBase,
  expectedPr,
  expectedRelease,
  expectedHead,
  expectedOwner,
  records,
  sharedLogin = true,
  separateConfirmation = null,
}) {
  const blockers = new Set();
  const scopeValid =
    boardScope(expectedBoard) &&
    FULL_SHA.test(expectedBase) &&
    Number.isSafeInteger(expectedPr) &&
    expectedPr > 0 &&
    FULL_SHA.test(expectedRelease) &&
    FULL_SHA.test(expectedHead) &&
    humanLogin(expectedOwner);

  if (!scopeValid || !Array.isArray(records)) {
    return {
      valid: false,
      blockers: ['invalid_owner_acceptance_scope'],
      acceptance: null,
      separate_confirmation_required: sharedLogin !== false,
      separate_confirmation_verified: false,
    };
  }

  const ownerLower = expectedOwner.toLowerCase();
  const validAccepts = [];
  let revoked = false;
  let unprovable = false;
  let uncertain = false;
  let staleOrMismatched = false;
  let forged = false;

  for (const record of records) {
    if (
      !record ||
      typeof record !== 'object' ||
      !['comment', 'review'].includes(record.kind) ||
      typeof record.text !== 'string'
    ) {
      uncertain = true;
      continue;
    }

    const actor = typeof record.actor === 'string' ? record.actor.trim() : '';
    const isOwnerActor = actor.length > 0 && actor.toLowerCase() === ownerLower;

    if (record.kind === 'review' && isOwnerActor && record.state === 'CHANGES_REQUESTED') {
      revoked = true;
    }

    const hasHeader = record.text
      .split(/\r?\n/)
      .some((line) => HEADER_CANDIDATE.test(line.trim()));
    if (!hasHeader) continue;

    if (!isOwnerActor) {
      forged = true;
      continue;
    }

    if (
      record.authenticated !== true ||
      record.actorType !== 'User' ||
      record.viaApp === true ||
      !humanLogin(actor)
    ) {
      unprovable = true;
      continue;
    }

    const parsed = parseOwnerAcceptance(record.text);
    if (!parsed.valid) {
      uncertain = true;
      continue;
    }

    const { receipt } = parsed;
    if (receipt.decision === 'REVOKE' || receipt.decision === 'DECLINE') {
      if (receipt.head === expectedHead) revoked = true;
      continue;
    }

    if (receipt.head !== expectedHead || (record.kind === 'review' && record.head && record.head !== expectedHead)) {
      staleOrMismatched = true;
      continue;
    }

    const matches =
      receipt.board === expectedBoard &&
      receipt.base === expectedBase &&
      receipt.pr === expectedPr &&
      receipt.release === expectedRelease &&
      receipt.owner.toLowerCase() === ownerLower;

    if (matches) validAccepts.push(receipt);
    else staleOrMismatched = true;
  }

  if (revoked) blockers.add('owner_acceptance_revoked');
  if (unprovable) blockers.add('unprovable_owner_intent');
  if (uncertain) blockers.add('uncertain_owner_acceptance');
  if (validAccepts.length > 1) blockers.add('uncertain_owner_acceptance');
  if (validAccepts.length === 0) {
    if (staleOrMismatched) blockers.add('stale_or_mismatched_owner_acceptance');
    if (forged) blockers.add('forged_owner_acceptance');
    blockers.add('owner_acceptance_required');
  }

  const requiresSeparate = sharedLogin !== false;
  let separateVerified = false;
  if (requiresSeparate) {
    if (!separateConfirmation) {
      blockers.add('separate_owner_confirmation_required');
    } else {
      const check = validateSeparateConfirmation({
        confirmation: separateConfirmation,
        expectedBoard,
        expectedBase,
        expectedPr,
        expectedRelease,
        expectedHead,
        expectedOwner,
      });
      if (check.valid) separateVerified = true;
      else blockers.add('invalid_separate_owner_confirmation');
    }
  }

  return {
    valid: blockers.size === 0,
    blockers: [...blockers],
    acceptance: validAccepts.length === 1 ? validAccepts[0] : null,
    separate_confirmation_required: requiresSeparate,
    separate_confirmation_verified: separateVerified,
  };
}

function readRegularFile(filePath, label) {
  const resolved = resolve(filePath);
  const stat = lstatSync(resolved);
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new Error(`${label} must be a regular non-symlink file`);
  }
  return readFileSync(resolved, 'utf8');
}

function parseBool(value, flag) {
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new Error(`--${flag} must be true or false`);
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

  for (const required of ['board', 'base', 'pr', 'release', 'expected-head', 'owner', 'actor']) {
    if (!options[required]) throw new Error(`missing required option: --${required}`);
  }
  if (Boolean(options['receipt-file']) === Boolean(options.text)) {
    throw new Error('provide exactly one of --receipt-file or --text');
  }
  if (!/^[1-9]\d*$/.test(options.pr)) throw new Error('invalid --pr: expected positive integer');
  return options;
}

function main() {
  try {
    const options = parseArgs(process.argv.slice(2));
    const text = options['receipt-file']
      ? readRegularFile(options['receipt-file'], 'receipt file')
      : options.text;
    const confirmation = options['confirmation-file']
      ? parseJSON(readRegularFile(options['confirmation-file'], 'confirmation file'))
      : null;
    const sharedLogin = options['shared-login']
      ? parseBool(options['shared-login'], 'shared-login')
      : true;
    const viaApp = options['via-app'] ? parseBool(options['via-app'], 'via-app') : false;
    const actorType = options['actor-type'] ?? 'User';

    const result = evaluateOwnerConsent({
      expectedBoard: options.board,
      expectedBase: options.base,
      expectedPr: Number(options.pr),
      expectedRelease: options.release,
      expectedHead: options['expected-head'],
      expectedOwner: options.owner,
      sharedLogin,
      separateConfirmation: confirmation,
      records: [
        {
          kind: 'comment',
          actor: options.actor,
          actorType,
          viaApp,
          authenticated: true,
          text,
        },
      ],
    });

    if (!result.valid) {
      console.error(`OWNER_ACCEPTANCE_STATUS=REJECTED REASON=${encode(result.blockers.join('; '))}`);
      process.exitCode = 1;
      return;
    }

    console.log(
      `OWNER_ACCEPTANCE_STATUS=VALID HEAD=${result.acceptance.head} ` +
        `OWNER=${encode(result.acceptance.owner)} ` +
        `SEPARATE_CONFIRMATION=${result.separate_confirmation_verified ? 'verified' : 'not-required'}`,
    );
  } catch (error) {
    console.error(`OWNER_ACCEPTANCE_STATUS=CHECK_FAILED REASON=${encode(error.message)}`);
    process.exitCode = 2;
  }
}

if (isMainModule(process.argv[1], import.meta.url)) main();
