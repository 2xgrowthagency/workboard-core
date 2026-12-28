import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  evaluateOwnerConsent,
  parseOwnerAcceptance,
  validateSeparateConfirmation,
} from '../scripts/check-owner-acceptance.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cli = join(root, 'scripts/check-owner-acceptance.mjs');

const BOARD = 'example/private-board';
const BASE = '1a'.repeat(20);
const RELEASE = '2b'.repeat(20);
const HEAD = '3c'.repeat(20);
const OTHER_SHA = '4d'.repeat(20);
const PR = 12;
const OWNER = 'board-owner';

function acceptText({
  head = HEAD,
  decision = 'ACCEPT',
  board = BOARD,
  base = BASE,
  pr = `#${PR}`,
  release = RELEASE,
  owner = OWNER,
} = {}) {
  return [
    `OWNER ACCEPT ${head}: ${decision}`,
    `Board: ${board}`,
    `Base: ${base}`,
    `PR: ${pr}`,
    `Release: ${release}`,
    `Owner: ${owner}`,
  ].join('\n');
}

function confirmation(overrides = {}) {
  return {
    schema_version: 1,
    confirmed: true,
    board: BOARD,
    base: BASE,
    pr: PR,
    release: RELEASE,
    head: HEAD,
    owner: OWNER,
    channel: 'direct-human-review',
    ...overrides,
  };
}

function record(overrides = {}) {
  return {
    kind: 'comment',
    actor: OWNER,
    actorType: 'User',
    viaApp: false,
    edited: false,
    authenticated: true,
    text: acceptText(),
    ...overrides,
  };
}

test('owner acceptance: parses strict OWNER ACCEPT receipts and rejects malformed, incomplete or duplicate blocks', () => {
  const ok = parseOwnerAcceptance(acceptText());
  assert.equal(ok.valid, true);
  assert.equal(ok.receipt.decision, 'ACCEPT');
  assert.equal(ok.receipt.head, HEAD);
  assert.equal(ok.receipt.board, BOARD);
  assert.equal(ok.receipt.base, BASE);
  assert.equal(ok.receipt.pr, PR);
  assert.equal(ok.receipt.release, RELEASE);
  assert.equal(ok.receipt.owner, OWNER);

  const bareRevoke = parseOwnerAcceptance(`OWNER ACCEPT ${HEAD}: REVOKE`);
  assert.equal(bareRevoke.valid, true);
  assert.equal(bareRevoke.receipt.decision, 'REVOKE');

  for (const bad of [
    '',
    `OWNER ACCEPT ${HEAD.slice(0, 7)}: ACCEPT\nBoard: ${BOARD}\nBase: ${BASE}\nPR: #${PR}\nRelease: ${RELEASE}\nOwner: ${OWNER}`,
    `OWNER ACCEPT ${HEAD.toUpperCase()}: ACCEPT\nBoard: ${BOARD}\nBase: ${BASE}\nPR: #${PR}\nRelease: ${RELEASE}\nOwner: ${OWNER}`,
    `OWNER ACCEPT ${HEAD}: MAYBE\nBoard: ${BOARD}\nBase: ${BASE}\nPR: #${PR}\nRelease: ${RELEASE}\nOwner: ${OWNER}`,
    `OWNER ACCEPT ${HEAD}: ACCEPT\nBoard: ${BOARD}\nBase: ${BASE}\nPR: #${PR}\nRelease: ${RELEASE}`,
    acceptText({ owner: 'bot-user[bot]' }),
    acceptText({ owner: '<owner>' }),
    acceptText({ pr: '12' }),
    acceptText({ pr: '#0' }),
    `${acceptText()}\nExtra: unexpected`,
    `${acceptText()}\n\n${acceptText()}`,
  ]) {
    assert.equal(parseOwnerAcceptance(bad).valid, false, `expected rejection for: ${bad}`);
  }
});

test('owner acceptance: evaluates authenticated owner consent and rejects missing, forged, bot, stale or revoked decisions', () => {
  const baseArgs = {
    expectedBoard: BOARD,
    expectedBase: BASE,
    expectedPr: PR,
    expectedRelease: RELEASE,
    expectedHead: HEAD,
    expectedOwner: OWNER,
    sharedLogin: false,
  };

  const pass = evaluateOwnerConsent({ ...baseArgs, records: [record()] });
  assert.equal(pass.valid, true);
  assert.deepEqual(pass.blockers, []);
  assert.equal(pass.separate_confirmation_required, false);
  assert.equal(pass.separate_confirmation_recorded, false);
  assert.equal(pass.separate_confirmation_authenticated, false);

  const missing = evaluateOwnerConsent({ ...baseArgs, records: [] });
  assert.equal(missing.valid, false);
  assert.ok(missing.blockers.includes('owner_acceptance_required'));

  const forged = evaluateOwnerConsent({ ...baseArgs, records: [record({ actor: 'impersonator' })] });
  assert.equal(forged.valid, false);
  assert.ok(forged.blockers.includes('forged_owner_acceptance'));

  const bot = evaluateOwnerConsent({ ...baseArgs, records: [record({ actorType: 'Bot' })] });
  assert.equal(bot.valid, false);
  assert.ok(bot.blockers.includes('unprovable_owner_intent'));

  const missingType = evaluateOwnerConsent({ ...baseArgs, records: [record({ actorType: '' })] });
  assert.equal(missingType.valid, false);
  assert.ok(missingType.blockers.includes('unprovable_owner_intent'));

  const viaApp = evaluateOwnerConsent({ ...baseArgs, records: [record({ viaApp: true })] });
  assert.equal(viaApp.valid, false);
  assert.ok(viaApp.blockers.includes('unprovable_owner_intent'));

  const edited = evaluateOwnerConsent({ ...baseArgs, records: [record({ edited: true })] });
  assert.equal(edited.valid, false);
  assert.ok(edited.blockers.includes('unprovable_owner_intent'));

  // An edited owner REVOKE naming another head still blocks unconditionally.
  const editedOtherHeadRevoke = evaluateOwnerConsent({
    ...baseArgs,
    records: [record(), record({ edited: true, text: `OWNER ACCEPT ${OTHER_SHA}: REVOKE` })],
  });
  assert.equal(editedOtherHeadRevoke.valid, false);
  assert.ok(editedOtherHeadRevoke.blockers.includes('unprovable_owner_intent'));

  const unauthenticated = evaluateOwnerConsent({ ...baseArgs, records: [record({ authenticated: false })] });
  assert.equal(unauthenticated.valid, false);
  assert.ok(unauthenticated.blockers.includes('unprovable_owner_intent'));

  for (const stale of [
    acceptText({ head: OTHER_SHA }),
    acceptText({ base: OTHER_SHA }),
    acceptText({ release: OTHER_SHA }),
    acceptText({ board: 'other/board' }),
    acceptText({ pr: '#99' }),
  ]) {
    const res = evaluateOwnerConsent({ ...baseArgs, records: [record({ text: stale })] });
    assert.equal(res.valid, false);
    assert.ok(res.blockers.includes('stale_or_mismatched_owner_acceptance'));
  }

  // PR reviews can only block, never accept (GitHub omits performed_via_github_app on reviews),
  // but an accidental acceptance pasted into a review does not stick once a valid comment exists.
  const reviewAccept = evaluateOwnerConsent({
    ...baseArgs,
    records: [{ kind: 'review', actor: OWNER, actorType: 'User', authenticated: true, state: 'APPROVED', head: HEAD, text: acceptText() }],
  });
  assert.equal(reviewAccept.valid, false);
  assert.ok(reviewAccept.blockers.includes('unprovable_owner_intent'));

  const reviewAcceptThenComment = evaluateOwnerConsent({
    ...baseArgs,
    records: [
      { kind: 'review', actor: OWNER, actorType: 'User', authenticated: true, state: 'APPROVED', head: HEAD, text: acceptText() },
      record(),
    ],
  });
  assert.equal(reviewAcceptThenComment.valid, true);

  // A malformed OWNER ACCEPT withdrawal in a plain review blocks as uncertain even with a valid comment.
  const malformedReviewWithdrawal = evaluateOwnerConsent({
    ...baseArgs,
    records: [
      record(),
      { kind: 'review', actor: OWNER, actorType: 'User', authenticated: true, state: 'COMMENTED', head: HEAD, text: `OWNER ACCEPT ${HEAD.slice(0, 7)}: REVOKE` },
    ],
  });
  assert.equal(malformedReviewWithdrawal.valid, false);
  assert.ok(malformedReviewWithdrawal.blockers.includes('uncertain_owner_acceptance'));

  const revokedByComment = evaluateOwnerConsent({
    ...baseArgs,
    records: [record(), record({ text: `OWNER ACCEPT ${HEAD}: REVOKE` })],
  });
  assert.equal(revokedByComment.valid, false);
  assert.ok(revokedByComment.blockers.includes('owner_acceptance_revoked'));

  const declinedByComment = evaluateOwnerConsent({
    ...baseArgs,
    records: [record({ text: acceptText({ decision: 'DECLINE' }) })],
  });
  assert.equal(declinedByComment.valid, false);
  assert.ok(declinedByComment.blockers.includes('owner_acceptance_revoked'));

  const revokedByReview = evaluateOwnerConsent({
    ...baseArgs,
    records: [record(), { kind: 'review', actor: OWNER, actorType: 'User', authenticated: true, state: 'CHANGES_REQUESTED', text: 'Hold this update.' }],
  });
  assert.equal(revokedByReview.valid, false);
  assert.ok(revokedByReview.blockers.includes('owner_acceptance_revoked'));

  // Dismissing an owner's blocking review does not revive prior acceptance.
  const dismissedReview = evaluateOwnerConsent({
    ...baseArgs,
    records: [record(), { kind: 'review', actor: OWNER, actorType: 'User', authenticated: true, state: 'DISMISSED', text: 'Hold this update.' }],
  });
  assert.equal(dismissedReview.valid, false);
  assert.ok(dismissedReview.blockers.includes('owner_acceptance_revoked'));
});

test('owner acceptance: shared login requires separate out-of-band human confirmation bound to exact coordinates', () => {
  const baseArgs = {
    expectedBoard: BOARD,
    expectedBase: BASE,
    expectedPr: PR,
    expectedRelease: RELEASE,
    expectedHead: HEAD,
    expectedOwner: OWNER,
    records: [record()],
    sharedLogin: true,
  };

  const unconfirmed = evaluateOwnerConsent(baseArgs);
  assert.equal(unconfirmed.valid, false);
  assert.equal(unconfirmed.separate_confirmation_required, true);
  assert.ok(unconfirmed.blockers.includes('separate_owner_confirmation_required'));

  const confirmed = evaluateOwnerConsent({ ...baseArgs, separateConfirmation: confirmation() });
  assert.equal(confirmed.valid, true);
  assert.equal(confirmed.separate_confirmation_recorded, true);
  assert.equal(confirmed.separate_confirmation_authenticated, false);

  for (const bad of [
    confirmation({ confirmed: false }),
    confirmation({ head: OTHER_SHA }),
    confirmation({ base: OTHER_SHA }),
    confirmation({ release: OTHER_SHA }),
    confirmation({ pr: PR + 1 }),
    confirmation({ board: 'other/board' }),
    confirmation({ owner: 'someone-else' }),
    confirmation({ channel: '' }),
    confirmation({ channel: 'TBD' }),
  ]) {
    assert.equal(
      validateSeparateConfirmation({
        confirmation: bad,
        expectedBoard: BOARD,
        expectedBase: BASE,
        expectedPr: PR,
        expectedRelease: RELEASE,
        expectedHead: HEAD,
        expectedOwner: OWNER,
      }).valid,
      false,
    );
    const rejected = evaluateOwnerConsent({ ...baseArgs, separateConfirmation: bad });
    assert.equal(rejected.valid, false);
    assert.ok(rejected.blockers.includes('invalid_separate_owner_confirmation'));
    assert.ok(rejected.details.length > 0);
  }
});

test('owner acceptance: manual GitHub CLI validates receipt and confirmation files and fails closed on symlinks or bad args', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'owner-accept-cli-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const receiptPath = join(dir, 'receipt.txt');
  const confirmPath = join(dir, 'confirm.json');
  const linkPath = join(dir, 'receipt-link.txt');
  writeFileSync(receiptPath, `${acceptText()}\n`);
  writeFileSync(confirmPath, `${JSON.stringify(confirmation(), null, 2)}\n`);
  symlinkSync(receiptPath, linkPath);

  const common = [
    cli,
    '--board', BOARD,
    '--base', BASE,
    '--pr', String(PR),
    '--release', RELEASE,
    '--expected-head', HEAD,
    '--owner', OWNER,
    '--actor', OWNER,
    '--actor-type', 'User',
    '--via-app', 'false',
    '--edited', 'false',
  ];

  // Missing --actor-type, --via-app or --edited fails closed (no silent defaults).
  const missingActorType = spawnSync(
    process.execPath,
    [cli, '--board', BOARD, '--base', BASE, '--pr', String(PR), '--release', RELEASE, '--expected-head', HEAD, '--owner', OWNER, '--actor', OWNER, '--via-app', 'false', '--edited', 'false', '--receipt-file', receiptPath],
    { encoding: 'utf8' },
  );
  assert.equal(missingActorType.status, 2);
  assert.match(missingActorType.stderr, /actor-type/);

  const missingEdited = spawnSync(
    process.execPath,
    [cli, '--board', BOARD, '--base', BASE, '--pr', String(PR), '--release', RELEASE, '--expected-head', HEAD, '--owner', OWNER, '--actor', OWNER, '--actor-type', 'User', '--via-app', 'false', '--receipt-file', receiptPath],
    { encoding: 'utf8' },
  );
  assert.equal(missingEdited.status, 2);
  assert.match(missingEdited.stderr, /edited/);

  // Default --shared-login is true (fail-closed) when no confirmation file is given.
  const defaultShared = spawnSync(process.execPath, [...common, '--receipt-file', receiptPath], { encoding: 'utf8' });
  assert.equal(defaultShared.status, 1);
  assert.match(defaultShared.stderr, /OWNER_ACCEPTANCE_STATUS=REJECTED/);
  assert.match(defaultShared.stderr, /separate_owner_confirmation_required/);

  const withConfirm = spawnSync(
    process.execPath,
    [...common, '--receipt-file', receiptPath, '--confirmation-file', confirmPath],
    { encoding: 'utf8' },
  );
  assert.equal(withConfirm.status, 0, withConfirm.stderr);
  assert.match(withConfirm.stdout, /OWNER_ACCEPTANCE_STATUS=VALID/);
  assert.match(withConfirm.stdout, /SEPARATE_CONFIRMATION=recorded-not-authenticated/);

  const badConfirmPath = join(dir, 'bad-confirm.json');
  writeFileSync(badConfirmPath, `${JSON.stringify(confirmation({ head: OTHER_SHA }), null, 2)}\n`);
  const withBadConfirm = spawnSync(
    process.execPath,
    [...common, '--receipt-file', receiptPath, '--confirmation-file', badConfirmPath],
    { encoding: 'utf8' },
  );
  assert.equal(withBadConfirm.status, 1);
  assert.match(withBadConfirm.stderr, /separate%20confirmation%20head%20mismatch/);

  const exclusive = spawnSync(
    process.execPath,
    [...common, '--text', acceptText(), '--shared-login', 'false'],
    { encoding: 'utf8' },
  );
  assert.equal(exclusive.status, 0, exclusive.stderr);
  assert.match(exclusive.stdout, /SEPARATE_CONFIRMATION=not-required/);

  const editedFlag = spawnSync(
    process.execPath,
    [cli, '--board', BOARD, '--base', BASE, '--pr', String(PR), '--release', RELEASE, '--expected-head', HEAD, '--owner', OWNER, '--actor', OWNER, '--actor-type', 'User', '--via-app', 'false', '--edited', 'true', '--receipt-file', receiptPath, '--shared-login', 'false'],
    { encoding: 'utf8' },
  );
  assert.equal(editedFlag.status, 1);
  assert.match(editedFlag.stderr, /unprovable_owner_intent/);

  const viaApp = spawnSync(
    process.execPath,
    [cli, '--board', BOARD, '--base', BASE, '--pr', String(PR), '--release', RELEASE, '--expected-head', HEAD, '--owner', OWNER, '--actor', OWNER, '--actor-type', 'User', '--via-app', 'true', '--edited', 'false', '--receipt-file', receiptPath, '--shared-login', 'false'],
    { encoding: 'utf8' },
  );
  assert.equal(viaApp.status, 1);
  assert.match(viaApp.stderr, /unprovable_owner_intent/);

  const symlink = spawnSync(
    process.execPath,
    [...common, '--receipt-file', linkPath, '--shared-login', 'false'],
    { encoding: 'utf8' },
  );
  assert.equal(symlink.status, 2);
  assert.match(symlink.stderr, /OWNER_ACCEPTANCE_STATUS=CHECK_FAILED/);

  const duplicateFlag = spawnSync(
    process.execPath,
    [...common, '--receipt-file', receiptPath, '--owner', OWNER],
    { encoding: 'utf8' },
  );
  assert.equal(duplicateFlag.status, 2);
  assert.match(duplicateFlag.stderr, /OWNER_ACCEPTANCE_STATUS=CHECK_FAILED/);
});
