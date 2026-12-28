import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, symlinkSync, unlinkSync, chmodSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { LEGACY_COMPAT_PATHS, MANIFEST, PREREQUISITES, generateManifest, loadRelease, validateManifest } from '../scripts/workboard-adopter.mjs';
import './helpers/git-isolation.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const script = join(root, 'scripts/workboard-adopter.mjs');
function git(repo, ...args) {
  const r = spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr); return r.stdout.trim();
}
function put(repo, path, text) { mkdirSync(dirname(join(repo, path)), { recursive: true }); writeFileSync(join(repo, path), text); }
function commit(repo) { git(repo, 'add', '.'); git(repo, 'commit', '-qm', 'fixture'); return git(repo, 'rev-parse', 'HEAD'); }
function init(repo) { mkdirSync(repo); git(repo, 'init', '-q', '-b', 'main'); git(repo, 'config', 'user.email', 'fixture@example.com'); git(repo, 'config', 'user.name', 'Fixture'); }
function setup(t) {
  const home = mkdtempSync(join(tmpdir(), 'adopter-test-')); t.after(() => rmSync(home, { recursive: true, force: true }));
  const core = join(home, 'core'); const adopter = join(home, 'adopter'); init(core); init(adopter);
  for (const path of [
    'README.md',
    'CONTRIBUTING.md',
    'RELEASE.md',
    'docs/workboard-workflow.md',
    'scripts/workboard-adopter.mjs',
    'scripts/check-workboard-capabilities.mjs',
    'scripts/check-workboard-git-preflight.mjs',
    'scripts/check-workboard-target-lock.mjs',
    'scripts/check-qa-receipt.mjs',
    'templates/issue-brief.md',
    'workboard-capabilities.json',
    'docs/releases/st-025-current-operating-model.md',
  ]) put(core, path, `portable fixture ${path}\n`);
  put(core, 'workboard-capabilities.json', JSON.stringify({
    protocol_version: '2.0.0',
    compatibility: { classification: 'breaking' },
    starter_sync: {
      release: 'ST-025',
      source_reference: 'https://github.com/2xgrowthagency/workboard-core/issues/57',
      adoption_record: 'docs/releases/st-025-current-operating-model.md',
    },
  }) + '\n');
  chmodSync(join(core, 'scripts/check-qa-receipt.mjs'), 0o755);
  put(core, MANIFEST, JSON.stringify(generateManifest(core), null, 2) + '\n');
  const ref = commit(core);
  return { home, core, adopter, ref };
}
function run(f, command, extra = []) {
  const r = spawnSync(process.execPath, [script, command, '--repo', f.adopter, '--core', f.core, '--core-ref', f.ref, ...extra], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  return { ...r, value: JSON.parse(r.stdout || r.stderr) };
}
function adopt(f) {
  const result = run(f, 'plan'); assert.equal(result.status, 0, result.stderr);
  const patch = join(f.home, 'upgrade.patch'); writeFileSync(patch, result.value.patch);
  git(f.adopter, 'switch', '-c', 'codex/upgrade');
  git(f.adopter, 'apply', '--check', patch); git(f.adopter, 'apply', patch);
  return result.value;
}
function ready(f, changes = {}) {
  const value = { schema_version: 1, core_commit: f.ref, identity: 'consistent', authority: 'single_writer', scheduler: 'disabled', checks: Object.fromEntries(PREREQUISITES.map(p => [p, 'verified'])), ...changes };
  const path = join(f.home, 'readiness.json'); writeFileSync(path, JSON.stringify(value)); return path;
}
// PR #77: Node sets argv[1] to a dash for a module read from standard input.
test('the update workflow can import its dependency chain from stdin without running a CLI', () => {
  const result = spawnSync(process.execPath, ['--input-type=module', '-'], {
    cwd: root,
    encoding: 'utf8',
    input: `
      import { readFileSync } from 'node:fs';
      import { enabled } from './scripts/workboard-update.mjs';
      const policy = JSON.parse(readFileSync('templates/workboard-update-policy.json', 'utf8'));
      console.log(enabled(policy, 'manual'));
    `,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout, 'false\n');
});
test('checked-in release manifest exactly describes the current portable tree and excludes legacy shims', () => {
  const generated = generateManifest(root);
  assert.deepEqual(JSON.parse(readFileSync(join(root, MANIFEST))), generated);
  for (const legacyPath of LEGACY_COMPAT_PATHS) {
    assert.equal(
      generated.files.some(file => file.path === legacyPath),
      false,
      `legacy compatibility path must not enter v2 adopter manifest: ${legacyPath}`,
    );
  }
});
// PR #76: a one-item array can pass a pattern check through implicit string conversion.
test('release metadata rejects arrays that stringify to valid strings', () => {
  const manifest = JSON.parse(readFileSync(join(root, MANIFEST)));
  for (const key of ['release', 'protocol_version', 'source_reference']) {
    assert.throws(() => validateManifest({ ...manifest, [key]: [manifest[key]] }), /invalid/, key);
  }
  assert.throws(() => validateManifest({ ...manifest, migrations: [manifest.migrations] }), /invalid migration records/);
  const file = manifest.files[0];
  file.sha256 = [file.sha256];
  assert.throws(() => validateManifest(manifest), /invalid compatibility hash/);
});
test('new adopter is blocked without manifest, then partial; patch is reviewable and idempotent', t => {
  const f = setup(t); assert.equal(run(f, 'check').value.status, 'BLOCKED');
  const before = git(f.adopter, 'status', '--porcelain');
  const proposal = run(f, 'plan').value;
  assert.equal(git(f.adopter, 'branch', '--show-current'), 'main');
  assert.equal(git(f.adopter, 'status', '--porcelain'), before);
  assert.equal(proposal.activation_authorized, false);
  assert.deepEqual(proposal.workshop, []);
  adopt(f);
  const check = run(f, 'check'); assert.equal(check.status, 1); assert.equal(check.value.status, 'PARTIAL_NOT_ACTIVE');
  const repeat = run(f, 'plan').value; assert.deepEqual(repeat.changes, []); assert.equal(repeat.patch, '');
});
test('a new adopter does not inherit private configuration or overwrite STRATEGY.md', t => {
  const f = setup(t);
  put(f.adopter, 'projects.yaml', 'private fixture binding: operator-a\n');
  put(f.adopter, 'AGENTS.md', 'private fixture policy: operator-a\n');
  put(f.adopter, 'STRATEGY.md', 'private operator vision: operator-a\n');
  put(f.adopter, 'adopter/scheduler.json', '{"enabled":false}\n');
  adopt(f);
  assert.equal(readFileSync(join(f.adopter, 'projects.yaml'), 'utf8'), 'private fixture binding: operator-a\n');
  assert.equal(readFileSync(join(f.adopter, 'AGENTS.md'), 'utf8'), 'private fixture policy: operator-a\n');
  assert.equal(readFileSync(join(f.adopter, 'STRATEGY.md'), 'utf8'), 'private operator vision: operator-a\n');
  assert.equal(readFileSync(join(f.adopter, 'adopter/scheduler.json'), 'utf8'), '{"enabled":false}\n');
  assert.equal(run(f, 'check').value.status, 'PARTIAL_NOT_ACTIVE');
});
test('current status requires pinned readiness; missing auth/intake/project remain inactive', t => {
  const f = setup(t); adopt(f);
  const r = run(f, 'check', ['--readiness', ready(f)]); assert.equal(r.status, 0); assert.equal(r.value.status, 'CURRENT'); assert.equal(r.value.activation_authorized, false);
  for (const missing of ['github_auth', 'brief_intake_path', 'project_host_binding']) {
    const checks = Object.fromEntries(PREREQUISITES.map(p => [p, p === missing ? 'missing' : 'verified']));
    const result = run(f, 'check', ['--readiness', ready(f, { checks })]);
    assert.equal(result.value.status, 'PARTIAL_NOT_ACTIVE'); assert.deepEqual(result.value.operator_prerequisites, [missing]);
  }
});
test('conflicting identity, authority and unsafe enabled scheduler block without mutation', t => {
  const f = setup(t); adopt(f);
  for (const changes of [{ identity: 'conflicting' }, { authority: 'conflicting' }, { scheduler: 'enabled', identity: 'unknown' }]) {
    const r = run(f, 'plan', ['--readiness', ready(f, changes)]); assert.equal(r.status, 2); assert.equal(r.value.status, 'BLOCKED'); assert.equal(r.value.patch, '');
  }
});
test('stale adopter upgrades from exact baseline and retains private configuration', t => {
  const f = setup(t); adopt(f); const oldRef = f.ref;
  put(f.adopter, 'projects.yaml', 'private fixture policy\n');
  put(f.core, 'scripts/check-qa-receipt.mjs', 'updated receipt contract\n');
  put(f.core, MANIFEST, JSON.stringify(generateManifest(f.core), null, 2) + '\n'); f.ref = commit(f.core);
  assert.equal(run(f, 'check').value.status, 'UPGRADE_REQUIRED');
  const p = run(f, 'plan', ['--previous-core-ref', oldRef]); assert.equal(p.status, 0, p.stderr);
  const path = join(f.home, 'update.patch'); writeFileSync(path, p.value.patch); git(f.adopter, 'apply', '--check', path); git(f.adopter, 'apply', path);
  assert.equal(readFileSync(join(f.adopter, 'projects.yaml'), 'utf8'), 'private fixture policy\n');
  assert.equal(run(f, 'check').value.status, 'PARTIAL_NOT_ACTIVE'); assert.equal(run(f, 'plan').value.patch, '');
});
test('unrecognized local edits block the entire patch without exposing contents', t => {
  const f = setup(t); adopt(f);
  put(f.adopter, 'scripts/check-qa-receipt.mjs', 'LOCAL CUSTOM POLICY\n');
  const r = run(f, 'plan', ['--previous-core-ref', f.ref]);
  assert.equal(r.value.status, 'BLOCKED'); assert.equal(r.value.patch, '');
  assert.ok(r.value.blockers.includes('unrecognized_local_content:scripts/check-qa-receipt.mjs'));
  assert.ok(!r.stdout.includes('LOCAL CUSTOM POLICY'));
});
test('legacy Core baseline permits first manifest without adopting unknown bytes', t => {
  const f = setup(t);
  unlinkSync(join(f.core, MANIFEST)); const legacy = commit(f.core);
  for (const file of generateManifest(f.core).files) {
    put(f.adopter, file.path, readFileSync(join(f.core, file.path)));
    chmodSync(join(f.adopter, file.path), parseInt(file.mode, 8));
  }
  const r = run(f, 'plan', ['--previous-core-ref', legacy]); assert.equal(r.status, 0, r.stderr);
  assert.ok(r.value.changes.includes(MANIFEST));
});
test('symlinked files and parent directories fail before following private data', t => {
  const f = setup(t); adopt(f);
  unlinkSync(join(f.adopter, 'scripts/check-qa-receipt.mjs'));
  symlinkSync(join(f.home, 'private-does-not-exist'), join(f.adopter, 'scripts/check-qa-receipt.mjs'));
  assert.equal(run(f, 'check').status, 2);
  rmSync(join(f.adopter, 'scripts'), { recursive: true }); symlinkSync(f.core, join(f.adopter, 'scripts'));
  assert.equal(run(f, 'plan').status, 2);
});
// The adoption contract distinguishes invalid input from an uninitialized board, also exit 2.
function rejectsCheck(f, extra, error) {
  const result = run(f, 'check', extra);
  assert.equal(result.status, 2);
  assert.equal(result.value.error, error);
}
test('pinned release rejects duplicate keys', t => {
  const f = setup(t); adopt(f);
  put(f.core, MANIFEST, readFileSync(join(f.core, MANIFEST), 'utf8').replace('"schema_version": 1', '"schema_version": 1, "schema_version": 1'));
  f.ref = commit(f.core);
  rejectsCheck(f, [], 'duplicate JSON key $["schema_version"]');
});
// Intent: a release loads through one batched read, so its cost does not grow with its file count.
test('loading a release starts the same number of git processes however many files it has', t => {
  const f = setup(t);
  const gitProcesses = ref => {
    const trace = join(f.home, `trace-${ref}`);
    const previous = process.env.GIT_TRACE2_EVENT;
    process.env.GIT_TRACE2_EVENT = trace;
    try { loadRelease(f.core, ref); } finally {
      if (previous === undefined) delete process.env.GIT_TRACE2_EVENT; else process.env.GIT_TRACE2_EVENT = previous;
    }
    return readFileSync(trace, 'utf8').trim().split('\n').filter(line => JSON.parse(line).event === 'start').length;
  };
  const small = gitProcesses(f.ref);
  assert.ok(small > 0);
  for (let i = 0; i < 10; i++) put(f.core, `docs/added-${i}.md`, `added guide ${i}\n`);
  put(f.core, MANIFEST, JSON.stringify(generateManifest(f.core), null, 2) + '\n');
  assert.equal(gitProcesses(commit(f.core)), small);
});
// Intent: the batched read returns each file's exact bytes and keeps the hash and mode checks.
test('a loaded release keeps exact file contents and refuses a changed mode, a changed hash or non-text bytes', t => {
  const f = setup(t);
  const contents = {
    'docs/empty.md': '',
    'docs/multibyte.md': 'Board’s café — 日本語\n',
    'docs/no-final-newline.md': 'last line',
    'docs/looks-like-a-batch-header.md': `\n${'a'.repeat(40)} blob 5\nhello\n`,
    'docs/same-content-1.md': 'shared\n',
    'docs/same-content-2.md': 'shared\n',
  };
  for (const [path, text] of Object.entries(contents)) put(f.core, path, text);
  put(f.core, MANIFEST, JSON.stringify(generateManifest(f.core), null, 2) + '\n');
  const release = loadRelease(f.core, commit(f.core));
  for (const [path, text] of Object.entries(contents)) assert.equal(release.files.get(path).toString('hex'), Buffer.from(text).toString('hex'), path);

  chmodSync(join(f.core, 'docs/empty.md'), 0o755);
  const changedMode = commit(f.core);
  assert.throws(() => loadRelease(f.core, changedMode), /release mode mismatch: docs\/empty\.md/);
  chmodSync(join(f.core, 'docs/empty.md'), 0o644);

  put(f.core, 'docs/multibyte.md', 'changed\n');
  const changedHash = commit(f.core);
  assert.throws(() => loadRelease(f.core, changedHash), /release hash mismatch: docs\/multibyte\.md/);

  put(f.core, 'docs/multibyte.md', Buffer.from([0x63, 0x61, 0x66, 0xe9, 0x0a]));
  put(f.core, MANIFEST, JSON.stringify(generateManifest(f.core), null, 2) + '\n');
  const latin1 = commit(f.core);
  assert.throws(() => loadRelease(f.core, latin1), /release hash mismatch: docs\/multibyte\.md/);
});
test('CLI rejects mutable refs, stale readiness, unknown fields/options and duplicates', t => {
  const f = setup(t); adopt(f);
  rejectsCheck(f, ['--typo', 'yes'], 'unknown, duplicate, or missing option');
  rejectsCheck(f, ['--repo', f.adopter], 'unknown, duplicate, or missing option');
  rejectsCheck(f, ['--readiness', ready(f, { core_commit: '0'.repeat(40) })], 'readiness must bind this exact core commit');
  rejectsCheck(f, ['--readiness', ready(f, { private_identity: 'forbidden' })], 'readiness: missing or unknown fields');
  rejectsCheck({ ...f, ref: 'main' }, [], 'core-ref must be an immutable lowercase 40-character commit');
});
test('read-only release loader ignores working tree edits and rejects unsafe inventory paths', t => {
  const f = setup(t); adopt(f); put(f.core, 'scripts/check-qa-receipt.mjs', 'dirty\n');
  assert.equal(loadRelease(f.core, f.ref).commit, f.ref);
  const m = JSON.parse(readFileSync(join(f.core, MANIFEST))); m.files[0].path = '../projects.yaml'; put(f.core, MANIFEST, JSON.stringify(m)); f.ref = commit(f.core);
  rejectsCheck(f, [], 'unsafe, duplicate, or unordered managed path');
});
test('locally removed baseline files block every patch', t => {
  const f = setup(t); adopt(f); const previous = f.ref;
  put(f.core, 'docs/workboard-workflow.md', 'updated portable instructions\n');
  put(f.core, MANIFEST, JSON.stringify(generateManifest(f.core), null, 2) + '\n'); f.ref = commit(f.core);
  unlinkSync(join(f.adopter, 'scripts/check-qa-receipt.mjs'));
  const r = run(f, 'plan', ['--previous-core-ref', previous]);
  assert.equal(r.status, 2); assert.equal(r.value.patch, '');
  assert.ok(r.value.blockers.includes('unrecognized_local_removal:scripts/check-qa-receipt.mjs'));
});
// PR #77: a new empty document must apply without a zero-line hunk or executable bit.
test('new release surfaces remain eligible for an existing adopter with a pinned baseline', t => {
  const f = setup(t); adopt(f); const previous = f.ref;
  put(f.core, 'docs/new-surface.md', 'new portable surface\n');
  put(f.core, 'docs/empty.md', '');
  put(f.core, MANIFEST, JSON.stringify(generateManifest(f.core), null, 2) + '\n'); f.ref = commit(f.core);
  const r = run(f, 'plan', ['--previous-core-ref', previous]);
  assert.equal(r.status, 0, r.stderr);
  const patch = join(f.home, 'new.patch'); writeFileSync(patch, r.value.patch);
  git(f.adopter, 'apply', '--check', patch); git(f.adopter, 'apply', patch);
  const empty = statSync(join(f.adopter, 'docs/empty.md'));
  assert.equal(empty.size, 0);
  assert.equal(empty.mode & 0o111, 0);
  assert.equal(run(f, 'check').value.status, 'PARTIAL_NOT_ACTIVE');
  assert.equal(run(f, 'plan').value.patch, '');
});
test('first adoption preserves executable modes and mode-only upgrades apply idempotently', t => {
  const f = setup(t); adopt(f); const previous = f.ref;
  const path = 'scripts/check-qa-receipt.mjs';
  assert.ok(statSync(join(f.adopter, path)).mode & 0o111);
  chmodSync(join(f.core, path), 0o644);
  put(f.core, MANIFEST, JSON.stringify(generateManifest(f.core), null, 2) + '\n'); f.ref = commit(f.core);
  assert.equal(run(f, 'check', ['--readiness', ready(f)]).value.status, 'UPGRADE_REQUIRED');
  const r = run(f, 'plan', ['--previous-core-ref', previous]); assert.equal(r.status, 0, r.stderr);
  const patch = join(f.home, 'mode.patch'); writeFileSync(patch, r.value.patch); git(f.adopter, 'apply', patch);
  assert.equal(statSync(join(f.adopter, path)).mode & 0o111, 0);
  assert.equal(run(f, 'check', ['--readiness', ready(f)]).value.status, 'CURRENT');
  assert.equal(run(f, 'plan').value.patch, '');
});
// Run the initialization guide's full suite once: the channel index never ships in a patch.
test('complete first adoption passes the shipped suite with board-owned instructions and strategy', {
  skip: !existsSync(join(root, 'channels/stable-v2.json')),
}, t => {
  const f = setup(t);
  for (const path of ['README.md', 'CONTRIBUTING.md', 'RELEASE.md']) unlinkSync(join(f.core, path));
  for (const file of generateManifest(root).files) {
    put(f.core, file.path, readFileSync(join(root, file.path)));
    chmodSync(join(f.core, file.path), parseInt(file.mode, 8));
  }
  put(f.core, MANIFEST, JSON.stringify(generateManifest(f.core), null, 2) + '\n'); f.ref = commit(f.core);
  adopt(f);
  const instructions = readFileSync(join(f.adopter, 'templates/board/AGENTS.md'), 'utf8')
    .replaceAll('{{BOARD_NAME}}', 'ops-board').replaceAll('{{BOARD_OWNER}}', 'operations').replaceAll('{{CORE_COMMIT}}', f.ref);
  put(f.adopter, 'AGENTS.md', instructions);
  put(f.adopter, 'STRATEGY.md', '## Vision\n\nTrack operational requests and their receipts.\n');
  const result = spawnSync(process.execPath, [join(f.adopter, 'scripts/check-workboard-capabilities.mjs'), '--repo', f.adopter], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const consumerEnv = { ...process.env };
  delete consumerEnv.NODE_TEST_CONTEXT;
  const shipped = JSON.parse(readFileSync(join(f.adopter, MANIFEST))).files
    .map(file => file.path).filter(path => path.endsWith('.test.mjs'));
  const consumers = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...shipped], {
    cwd: f.adopter, encoding: 'utf8', env: consumerEnv,
  });
  assert.equal(consumers.status, 0, consumers.stdout + consumers.stderr);
  const passed = Number(consumers.stdout.match(/^# pass (\d+)$/m)?.[1]);
  assert.ok(passed > 0, consumers.stdout + consumers.stderr);
  assert.equal(run(f, 'check', ['--readiness', ready(f)]).value.status, 'CURRENT');
});
