import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { generateManifest, loadRelease, MANIFEST, PREREQUISITES, LEGACY_COMPAT_PATHS } from '../scripts/workboard-adopter.mjs';
import { CORE_CAPABILITIES, refreshEvidenceDigests } from '../scripts/check-workboard-capabilities.mjs';
import { INDEX, ORIGIN, canonical, digest, entryDigest, validateIndex, appendOnly, verifyPayloads,
  verifyPublicationHistory, validatePublication, makePin, readChannel, migrationReport, trustedSnapshot } from '../scripts/workboard-channel.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const baseline = '5be26c0c0af6514dbbaf953d908bbd156704d128';
// The public index and Core history are intentionally not delivered to adopters.
const coreTest = (name, fn) => test(name, { skip: !existsSync(join(root, INDEX)) }, fn);
// Fixture commits have their own identity, not the execution environment's author.
function git(repo, ...args) {
  const env = { ...process.env }; for (const k of ['GIT_AUTHOR_NAME', 'GIT_AUTHOR_EMAIL', 'GIT_COMMITTER_NAME', 'GIT_COMMITTER_EMAIL']) delete env[k];
  return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', env }).trim();
}
function put(repo, path, data) { mkdirSync(dirname(join(repo, path)), { recursive: true }); writeFileSync(join(repo, path), data); }
function commit(repo, subject = 'test: disposable channel history') { git(repo, 'add', '.'); git(repo, 'commit', '-qm', subject); return git(repo, 'rev-parse', 'HEAD'); }
function index(entries = []) { return { schema_version: 1, repository: ORIGIN, channel: 'stable-v2', entries }; }
function publish(f, entries) { put(f.core, INDEX, JSON.stringify(index(entries), null, 2) + '\n'); return commit(f.core); }
function entry(core, ref, prior) {
  const m = JSON.parse(git(core, 'show', `${ref}:${MANIFEST}`));
  return { schema_version: 1, kind: 'release', sequence: prior ? prior.sequence + 1 : 1, previous_entry_sha256: prior ? entryDigest(prior) : null,
    commit: ref, manifest_sha256: digest(git(core, 'show', `${ref}:${MANIFEST}`) + '\n'),
    release: m.release, protocol_version: m.protocol_version, compatibility: m.compatibility, source_reference: m.source_reference, migrations: m.migrations };
}
function release(f, compatibility = 'backward-compatible', version = '2.0.1') {
  put(f.core, 'README.md', readFileSync(join(f.core, 'README.md'), 'utf8') + '\nRead-only channel checks never activate a board.\n');
  const caps = JSON.parse(readFileSync(join(f.core, 'workboard-capabilities.json')));
  caps.protocol_version = version; caps.compatibility.classification = compatibility;
  caps.starter_sync = { release: 'ST-026', commit: null, source_reference: 'https://github.com/2xgrowthagency/workboard-core/issues/61', adoption_record: 'docs/releases/st-026-stable-v2-channel.md' };
  put(f.core, caps.starter_sync.adoption_record, readFileSync(join(root, caps.starter_sync.adoption_record), 'utf8').replace('compatibility: backward-compatible', `compatibility: ${compatibility}`));
  put(f.core, 'workboard-capabilities.json', JSON.stringify(caps, null, 2) + '\n');
  refreshEvidenceDigests({ repo: f.core });
  put(f.core, MANIFEST, JSON.stringify(generateManifest(f.core), null, 2) + '\n');
  return commit(f.core);
}
function setup(t) {
  const home = mkdtempSync(join(tmpdir(), 'core-channel-')); t.after(() => rmSync(home, { recursive: true, force: true }));
  const core = join(home, 'core');
  execFileSync('git', ['clone', '-q', '--shared', '--no-checkout', root, core]);
  git(core, 'config', 'user.name', 'Core fixture'); git(core, 'config', 'user.email', 'fixture@example.com');
  git(core, 'checkout', '-qb', 'fixture', baseline);
  const f = { home, core }; f.empty = publish(f, []); f.first = entry(core, baseline); f.p1 = publish(f, [f.first]);
  f.r2 = release(f); f.second = entry(core, f.r2, f.first); f.p2 = publish(f, [f.first, f.second]);
  const adopter = join(home, 'adopter'); execFileSync('git', ['clone', '-q', '--shared', '--no-checkout', core, adopter]);
  git(adopter, 'config', 'user.name', 'Core fixture'); git(adopter, 'config', 'user.email', 'fixture@example.com');
  git(adopter, 'checkout', '-qb', 'review', baseline);
  put(adopter, 'AGENTS.md', 'Private operator instructions remain private.\n'); put(adopter, 'STRATEGY.md', 'Private board strategy.\n');
  commit(adopter); f.repo = adopter; f.pin = makePin(f.first, f.p1);
  return f;
}
function read(f, extra = {}) { return readChannel({ core: f.core, snapshot: f.p2, repo: f.repo, pin: f.pin, ...extra }); }
function withdrawal(f, target = 2) {
  return { schema_version: 1, kind: 'withdrawal', sequence: 3, previous_entry_sha256: entryDigest(f.second), target_sequence: target,
    reason: 'A regression requires maintainer review.', source_reference: 'https://github.com/2xgrowthagency/workboard-core/issues/61' };
}
function evidence(label, value) {
  if (process.env.WOC_CHANNEL_TRANSCRIPT) process.stdout.write(`ACCEPTANCE ${label}\n${JSON.stringify(value, null, 2)}\n`);
}

coreTest('approved publication gate validates the real repository channel history at the candidate head', () => {
  const candidate = git(root, 'rev-parse', 'HEAD');
  const base = git(root, 'rev-parse', `${candidate}^1`);
  const verified = validatePublication({ core: root, base, candidate });
  assert.equal(verified.channel_status, 'VALID_PUBLICATION');
  assert.equal(verified.entries, JSON.parse(git(root, 'show', `${candidate}:${INDEX}`)).entries.length);
});

coreTest('approved channel contract: strict empty index, canonical digest and malformed history rejection', async t => {
  const checkedIn = JSON.parse(readFileSync(join(root, INDEX)));
  assert.equal(validateIndex(checkedIn).channel, 'stable-v2');
  assert.deepEqual(validateIndex(index()), index());
  assert.equal(generateManifest(root).files.some(f => f.path === INDEX), false);
  assert.equal(canonical({ b: 2, a: 1 }), '{"a":1,"b":2}');
  const home = mkdtempSync(join(tmpdir(), 'channel-origin-')); t.after(() => rmSync(home, { recursive: true, force: true }));
  git(home, 'init', '-q'); git(home, 'remote', 'add', 'origin', 'https://github.com/other/core');
  await assert.rejects(trustedSnapshot(home), /canonical origin required/);
  const cli = spawnSync(process.execPath, [join(root, 'scripts/workboard-channel.mjs'), 'read', '--core', root, '--snapshot', baseline], { encoding: 'utf8' });
  assert.equal(cli.status, 2); assert.equal(JSON.parse(cli.stderr).patch, '');
  for (const bad of [ { ...index(), repository: 'https://github.com/other/core' }, { ...index(), schema_version: 2 }, { ...index(), surprise: true } ]) {
    assert.throws(() => validateIndex(bad));
  }
});

coreTest('approved publication contract: actual merged trees, full chain, append-only history and all coordinates', t => {
  const f = setup(t);
  assert.equal(validatePublication({ core: f.core, base: baseline, candidate: f.empty }).channel_status, 'VALID_PUBLICATION');
  assert.equal(validatePublication({ core: f.core, base: f.r2, candidate: f.p2 }).verified_releases, 1);
  assert.equal(verifyPublicationHistory(f.core, f.p2).payloads.size, 2);
  assert.throws(() => validatePublication({ core: f.core, base: f.p1, candidate: f.p2 }), /history/);
  for (const change of [ { sequence: 4 }, { previous_entry_sha256: '0'.repeat(64) }, { manifest_sha256: '0'.repeat(64) },
    { release: 'ST-999' }, { protocol_version: '2.9.0' }, { compatibility: 'breaking' }, { migrations: ['docs/releases/missing.md'] },
    { source_reference: 'https://github.com/2xgrowthagency/workboard-core/issues/999' }, { schema_version: 2 }, { extra: true } ]) {
    assert.throws(() => verifyPayloads(f.core, index([f.first, { ...f.second, ...change }]), f.r2));
  }
  assert.throws(() => appendOnly(index([f.first, f.second]), index([f.first])), /rewritten/);
  assert.throws(() => appendOnly(index([f.first]), index([{ ...f.first, release: 'ST-999' }])), /rewritten/);
  const rewrite = publish(f, [f.first]);
  assert.throws(() => verifyPublicationHistory(f.core, rewrite), /rewritten/);
  git(f.core, 'checkout', '-B', 'duplicate-json', f.p2);
  put(f.core, INDEX, JSON.stringify(index([f.first, f.second])).replace('\"schema_version\":1', '\"schema_version\":1,\"schema_version\":1'));
  const duplicate = commit(f.core); assert.throws(() => verifyPublicationHistory(f.core, duplicate), /duplicate/i);
  evidence('publication', { bootstrap: f.empty, valid: f.p2, rejected: 'unmerged payload, rewrite, gap, unknown fields and coordinate drift' });
});

coreTest('approved adoption contract: compatible plan, repeat, byte/mode rollback, private preservation and independent readiness', t => {
  const f = setup(t); const before = git(f.repo, 'rev-parse', 'HEAD');
  const plan = read(f); assert.equal(plan.channel_status, 'UPDATE_AVAILABLE'); assert.equal(plan.readiness_status, 'UPGRADE_REQUIRED');
  assert.equal(plan.activation_authorized, false); assert.deepEqual(plan.checked_sequences, [2]); assert.ok(plan.patch.includes('README.md'));
  const privateBefore = ['AGENTS.md', 'STRATEGY.md'].map(p => readFileSync(join(f.repo, p), 'utf8'));
  const patch = join(f.home, 'proposal.patch'); writeFileSync(patch, plan.patch);
  git(f.repo, 'apply', '--check', patch); git(f.repo, 'apply', patch); commit(f.repo);
  const adopted = read(f, { pin: makePin(f.second, f.p2) });
  assert.equal(adopted.channel_status, 'NO_UPDATE'); assert.equal(adopted.readiness_status, 'PARTIAL_NOT_ACTIVE'); assert.equal(adopted.patch, '');
  const current = read(f, { pin: makePin(f.second, f.p2), attestation: { schema_version: 1, core_commit: f.r2, identity: 'consistent', authority: 'single_writer', scheduler: 'disabled', checks: Object.fromEntries(PREREQUISITES.map(p => [p, 'verified'])) } });
  assert.equal(current.readiness_status, 'CURRENT'); assert.equal(current.activation_authorized, false);
  assert.deepEqual(['AGENTS.md', 'STRATEGY.md'].map(p => readFileSync(join(f.repo, p), 'utf8')), privateBefore);
  git(f.repo, 'revert', '--no-edit', 'HEAD');
  assert.equal(git(f.repo, 'diff', before, 'HEAD', '--'), '');
  assert.equal(read(f).channel_status, 'UPDATE_AVAILABLE');
  evidence('compatible-and-rollback', { plan: { ...plan, patch: '<reviewed patch applied only to disposable repository>' }, adopted, rollback: 'git diff empty, bytes and modes restored, private files unchanged' });
});

coreTest('approved unsafe adoption stops: local edits, missing pin, missing files, unsafe readiness and pin rewrite', t => {
  const f = setup(t);
  assert.equal(read(f, { pin: undefined }).channel_status, 'ENROLLMENT_REQUIRED');
  assert.equal(read(f, { pin: undefined, snapshot: f.empty }).channel_status, 'NO_UPDATE');
  assert.throws(() => read(f, { pin: { ...f.pin, manifest_sha256: '0'.repeat(64) } }), /changed or missing/);
  assert.throws(() => read(f, { pin: { ...f.pin, publication_commit: f.empty } }), /not published/);
  put(f.repo, 'README.md', 'Local customization\n'); assert.throws(() => read(f), /clean/); commit(f.repo);
  const blocked = read(f); assert.equal(blocked.channel_status, 'BLOCKED'); assert.equal(blocked.patch, ''); assert.ok(blocked.blockers.includes('accepted_baseline_drift'));
  git(f.repo, 'revert', '--no-edit', 'HEAD');
  git(f.repo, 'rm', '-q', 'README.md'); commit(f.repo); assert.equal(read(f).patch, ''); git(f.repo, 'revert', '--no-edit', 'HEAD');
  const prerequisites = JSON.parse(readFileSync(join(root, 'templates/adopter-readiness.json')));
  const unsafe = read(f, { attestation: { ...prerequisites, core_commit: f.r2, identity: 'conflicting', authority: 'conflicting', scheduler: 'enabled' } });
  assert.equal(unsafe.channel_status, 'BLOCKED'); assert.equal(unsafe.patch, '');
  evidence('blocked-adoption', { blocked, unsafe });
});

coreTest('approved intervening semantics: breaking release cannot be skipped; withdrawal blocks both pending and accepted pins', t => {
  const f = setup(t);
  const w = withdrawal(f); const withdrawn = publish(f, [f.first, f.second, w]);
  assert.equal(read(f, { snapshot: withdrawn }).channel_status, 'BLOCKED');
  assert.equal(read(f, { snapshot: withdrawn }).patch, '');
  const patch = join(f.home, 'adopt.patch'); writeFileSync(patch, read(f).patch); git(f.repo, 'apply', patch); commit(f.repo);
  assert.equal(read(f, { snapshot: withdrawn, pin: makePin(f.second, f.p2) }).channel_status, 'BLOCKED');
  const breaking = release(f, 'behavior-change', '2.1.0'); const e4 = { ...entry(f.core, breaking, w), sequence: 4 };
  const p4 = publish(f, [f.first, f.second, w, e4]);
  const compatible = release(f, 'backward-compatible', '2.1.1'); const e5 = entry(f.core, compatible, e4);
  const p5 = publish(f, [f.first, f.second, w, e4, e5]);
  const report = read(f, { snapshot: p5 }); assert.equal(report.patch, '');
  assert.ok(report.blockers.includes('migration_required:4:behavior-change'));
  const downgrade = release(f, 'backward-compatible', '2.0.0'); const e6 = entry(f.core, downgrade, e5); const p6 = publish(f, [f.first, f.second, w, e4, e5, e6]);
  assert.throws(() => read(f, { snapshot: p6 }), /downgrade/);
  git(f.core, 'checkout', '-B', 'removal-test', f.p2);
  git(f.core, 'rm', '-q', 'docs/releases/st-011-task-packet-metadata.md');
  const removed = release(f, 'backward-compatible', '2.0.2'); const removedEntry = entry(f.core, removed, f.second);
  const removedPub = publish(f, [f.first, f.second, removedEntry]);
  const removal = read(f, { snapshot: removedPub });
  assert.equal(removal.patch, ''); assert.ok(removal.blockers.some(b => b.startsWith('removed_surface_requires_migration:3:')));
  evidence('withdrawal-and-intervening', { pending: withdrawn, accepted: 'blocked', intervening: report, downgrade: 'rejected', p4 });
});

coreTest('approved payload validation: capability evidence drift and Git mode tampering cannot be promoted', t => {
  const f = setup(t);
  const caps = JSON.parse(readFileSync(join(f.core, 'workboard-capabilities.json')));
  caps.capabilities.adopter_readiness.evidence_sha256 = '0'.repeat(64);
  put(f.core, 'workboard-capabilities.json', JSON.stringify(caps, null, 2) + '\n');
  put(f.core, MANIFEST, JSON.stringify(generateManifest(f.core), null, 2) + '\n');
  const stale = commit(f.core); const e3 = entry(f.core, stale, f.second); const p3 = publish(f, [f.first, f.second, e3]);
  assert.throws(() => verifyPublicationHistory(f.core, p3), /invalid capabilities/);
  git(f.core, 'checkout', '-B', 'unlisted-test', f.p2);
  put(f.core, 'docs/unlisted-channel-change.md', 'An unlisted change cannot be published.\n');
  const unlisted = commit(f.core); const unlistedEntry = entry(f.core, unlisted, f.second); const unlistedPub = publish(f, [f.first, f.second, unlistedEntry]);
  assert.throws(() => verifyPublicationHistory(f.core, unlistedPub), /unlisted release surface/);
  git(f.core, 'checkout', '-B', 'hash-test', f.p2);
  put(f.core, 'README.md', 'Tampered bytes not represented by the reviewed manifest.\n');
  const corrupt = commit(f.core); const badHash = entry(f.core, corrupt, f.second); const hashPub = publish(f, [f.first, f.second, badHash]);
  assert.throws(() => verifyPublicationHistory(f.core, hashPub), /hash mismatch/);
  git(f.core, 'checkout', '-B', 'mode-test', f.p2);
  chmodSync(join(f.core, 'scripts/check-qa-receipt.mjs'), 0o755);
  const currentMode = git(f.core, 'ls-tree', 'HEAD', 'scripts/check-qa-receipt.mjs').slice(0, 6);
  chmodSync(join(f.core, 'scripts/check-qa-receipt.mjs'), currentMode === '100755' ? 0o644 : 0o755);
  const tampered = commit(f.core); const modeEntry = entry(f.core, tampered, f.second); const modePub = publish(f, [f.first, f.second, modeEntry]);
  assert.throws(() => verifyPublicationHistory(f.core, modePub), /mode mismatch/);
});

coreTest('approved historical migration: actual ST-024 ownership and retired surfaces, no v2 bypass and no writes', t => {
  const f = setup(t); const historical = git(f.core, 'rev-parse', 'c01543b');
  const before = git(f.core, 'status', '--porcelain'); const report = migrationReport(f.core, historical, baseline);
  assert.equal(report.channel_status, 'MIGRATION_REQUIRED'); assert.equal(report.patch, ''); assert.equal(report.activation_authorized, false);
  assert.deepEqual(report.ownership.added, ['STRATEGY.md']); assert.deepEqual(report.ownership.removed, ['tasks/']);
  assert.ok(report.retired_surfaces.includes('ORCHESTRATOR.md'));
  assert.ok(report.retired_surfaces.includes('docs/linear-single-writer.md'));
  assert.deepEqual(new Set(report.preserved_legacy_shims), LEGACY_COMPAT_PATHS);
  for (const path of LEGACY_COMPAT_PATHS) assert.equal(report.retired_surfaces.includes(path), false);
  assert.throws(() => loadRelease(f.core, historical), /ownership boundary mismatch/);
  assert.equal(git(f.core, 'status', '--porcelain'), before);
  const cli = spawnSync(process.execPath, [join(root, 'scripts/workboard-channel.mjs'), 'migration', '--core', f.core, '--previous-core-ref', historical, '--core-ref', baseline], { encoding: 'utf8' });
  assert.equal(cli.status, 0, cli.stderr); assert.deepEqual(JSON.parse(cli.stdout), report);
  git(f.core, 'checkout', '-B', 'legacy-tamper', historical);
  const m = JSON.parse(readFileSync(join(f.core, MANIFEST))); m.files[0].sha256 = '0'.repeat(64);
  put(f.core, MANIFEST, JSON.stringify(m, null, 2) + '\n'); const corrupted = commit(f.core);
  assert.throws(() => migrationReport(f.core, corrupted, corrupted), /historical inventory drift/);
  evidence('actual-st-024', report);
});

coreTest('chosen from-pin policy keeps historical assurance without imposing future capability rules before the pin', t => {
  const f = setup(t);
  const caps = JSON.parse(readFileSync(join(f.core, 'workboard-capabilities.json')));
  caps.capabilities.stable_v2_reader = { ...caps.capabilities.adopter_readiness,
    summary: 'Read-only stable v2 discovery preserves the adopted portable boundary.' };
  put(f.core, 'workboard-capabilities.json', JSON.stringify(caps, null, 2) + '\n');
  const r3 = release(f, 'backward-compatible', '2.0.2'); const third = entry(f.core, r3, f.second);
  const p3 = publish(f, [f.first, f.second, third]);
  const patch = join(f.home, 'baseline.patch'); writeFileSync(patch, read(f, { snapshot: p3 }).patch);
  git(f.repo, 'apply', '--check', patch); git(f.repo, 'apply', patch); commit(f.repo);
  // Model a later reader making the already-supported capability mandatory.
  CORE_CAPABILITIES.push('stable_v2_reader');
  t.after(() => { assert.equal(CORE_CAPABILITIES.pop(), 'stable_v2_reader'); });
  assert.throws(() => verifyPayloads(f.core, index([f.first, f.second, third]), r3), /missing core capability stable_v2_reader/);
  const accepted = read(f, { snapshot: p3, pin: makePin(third, p3) });
  assert.equal(accepted.channel_status, 'NO_UPDATE'); assert.equal(accepted.readiness_status, 'PARTIAL_NOT_ACTIVE');
  assert.equal(accepted.activation_authorized, false);
  assert.equal(read(f, { snapshot: p3, pin: undefined }).channel_status, 'ENROLLMENT_REQUIRED');
  assert.throws(() => read(f, { snapshot: p3 }), /missing core capability stable_v2_reader/);
  assert.equal(validatePublication({ core: f.core, base: r3, candidate: p3 }).verified_releases, 1);
  assert.throws(() => validatePublication({ core: f.core, base: f.r2, candidate: f.p2 }), /missing core capability stable_v2_reader/);
  const badHistory = index([{ ...f.first, manifest_sha256: '0'.repeat(64) }, f.second, third]);
  badHistory.entries[1].previous_entry_sha256 = entryDigest(badHistory.entries[0]);
  badHistory.entries[2].previous_entry_sha256 = entryDigest(badHistory.entries[1]);
  assert.throws(() => verifyPayloads(f.core, badHistory, r3, { fullFromSequence: 3 }), /manifest digest mismatch/);
  assert.equal(accepted.patch, '');
  evidence('chosen-from-pin-policy', { accepted, strictOlderPayload: 'rejected under newer mandatory-capability rule',
    publication: 'fully checked newly appended release only', historicalTampering: 'rejected despite pre-pin payload boundary' });
});
