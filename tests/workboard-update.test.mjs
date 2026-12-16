import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { generateManifest, PREREQUISITES } from '../scripts/workboard-adopter.mjs';
import { refreshEvidenceDigests } from '../scripts/check-workboard-capabilities.mjs';
import { digest, entryDigest, INDEX, makePin, ORIGIN } from '../scripts/workboard-channel.mjs';
import { candidate, CUSTODY, enabled, GitHubTransport, PIN, plan, POLICY, proposalBody, publish, readiness, reconcile, validatePolicy } from '../scripts/workboard-update.mjs';
import { OfflineGitHub } from './helpers/update-host.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const baseline = '5be26c0c0af6514dbbaf953d908bbd156704d128';
const coreTest = (name, fn) => test(name, { skip: !existsSync(join(root, INDEX)) }, fn);
// Disposable fixtures must work without a developer's identity or OS guesses.
process.env.GIT_CONFIG_GLOBAL = process.platform === 'win32' ? 'NUL' : '/dev/null';
process.env.GIT_CONFIG_NOSYSTEM = '1';
process.env.GIT_CONFIG_COUNT = '1';
process.env.GIT_CONFIG_KEY_0 = 'user.useConfigOnly';
process.env.GIT_CONFIG_VALUE_0 = 'true';
for (const key of ['GIT_CONFIG_PARAMETERS', 'GIT_AUTHOR_NAME', 'GIT_AUTHOR_EMAIL', 'GIT_COMMITTER_NAME', 'GIT_COMMITTER_EMAIL']) delete process.env[key];
const fixtureEnv = { ...process.env };
function git(repo, ...args) { return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', env: fixtureEnv }).trim(); }
function put(repo, path, data) { mkdirSync(dirname(join(repo, path)), { recursive: true }); writeFileSync(join(repo, path), data); }
function json(value) { return JSON.stringify(value, null, 2) + '\n'; }
function commit(repo) { git(repo, 'add', '.'); git(repo, 'commit', '-qm', 'test: disposable reviewed update fixture'); return git(repo, 'rev-parse', 'HEAD'); }
function identity(repo) { git(repo, 'config', 'user.name', 'Core fixture'); git(repo, 'config', 'user.email', 'fixture@example.invalid'); }
function publishIndex(f, entries) {
  put(f.core, INDEX, json({ schema_version: 1, repository: ORIGIN, channel: 'stable-v2', entries }));
  return commit(f.core);
}
function entry(core, ref, previous) {
  const bytes = execFileSync('git', ['-C', core, 'show', `${ref}:workboard-adopter-release.json`]);
  const m = JSON.parse(bytes);
  return { schema_version: 1, kind: 'release', sequence: previous ? previous.sequence + 1 : 1,
    previous_entry_sha256: previous ? entryDigest(previous) : null, commit: ref, manifest_sha256: digest(bytes),
    release: m.release, protocol_version: m.protocol_version, compatibility: m.compatibility, source_reference: m.source_reference, migrations: m.migrations };
}
function fixture(t, compatibility = 'backward-compatible') {
  const home = mkdtempSync(join(tmpdir(), 'core-update-')); t.after(() => rmSync(home, { recursive: true, force: true }));
  const core = join(home, 'core'); execFileSync('git', ['clone', '-q', '--shared', '--no-checkout', root, core]); identity(core);
  git(core, 'checkout', '-qb', 'fixture', baseline);
  const f = { home, core }; f.first = entry(core, baseline); f.p1 = publishIndex(f, [f.first]);
  put(core, 'README.md', readFileSync(join(core, 'README.md'), 'utf8') + '\nReviewed update fixture.\n');
  chmodSync(join(core, 'scripts/check-workboard-target-lock.mjs'), 0o755);
  const caps = JSON.parse(readFileSync(join(core, 'workboard-capabilities.json')));
  caps.protocol_version = '2.0.1'; caps.compatibility.classification = compatibility;
  caps.starter_sync = { release: 'ST-026', commit: null, source_reference: 'https://github.com/2xgrowthagency/workboard-core/issues/61', adoption_record: 'docs/releases/st-026-stable-v2-channel.md' };
  put(core, caps.starter_sync.adoption_record, readFileSync(join(root, 'docs/releases/st-026-stable-v2-channel.md'), 'utf8').replace('compatibility: backward-compatible', `compatibility: ${compatibility}`));
  put(core, 'workboard-capabilities.json', json(caps)); refreshEvidenceDigests({ repo: core });
  put(core, 'workboard-adopter-release.json', json(generateManifest(core))); f.target = commit(core);
  f.second = entry(core, f.target, f.first); f.snapshot = publishIndex(f, [f.first, f.second]);
  const repo = join(home, 'board'); execFileSync('git', ['clone', '-q', '--no-hardlinks', '--no-checkout', core, repo]); identity(repo);
  git(repo, 'checkout', '-qb', 'main', baseline);
  put(repo, 'AGENTS.md', readFileSync(join(repo, 'AGENTS.md'), 'utf8') + '\nPrivate board instructions.\n');
  put(repo, 'STRATEGY.md', readFileSync(join(repo, 'STRATEGY.md'), 'utf8') + '\nPrivate board strategy.\n');
  put(repo, 'projects.yaml', 'private-binding: untouched\n');
  f.policy = { schema_version: 1, board: 'example/private-board', base: 'main', mode: 'proposals', cadence: 'weekly', paused: false,
    opt_in: true, merger: 'reviewed-merger', brief: 'https://github.com/example/private-board/issues/1',
    required_checks: ['test'], protected_paths: ['private'], reauthorizations: [] };
  put(repo, POLICY, json(f.policy)); put(repo, PIN, json(makePin(f.first, f.p1)));
  put(repo, '.workboard-update/readiness.json', json({ schema_version: 1, core_commit: baseline, identity: 'consistent',
    authority: 'single_writer', scheduler: 'disabled', checks: Object.fromEntries(PREREQUISITES.map(x => [x, 'missing'])) }));
  f.base = commit(repo); f.repo = repo;
  const remote = join(home, 'remote.git'); execFileSync('git', ['clone', '-q', '--bare', repo, remote]); identity(remote); f.remote = remote;
  return f;
}
// The stand-in models only host storage and unknown responses. File trees,
// commits, create-only refs and lock compare-and-swap use actual disposable Git.
class LocalTransport {
  constructor(f) { this.f = f; this.proposals = []; this.calls = []; this.owner = null; this.hook = null; }
  async observe() {
    if (this.hook) await this.hook();
    const refs = git(this.f.remote, 'for-each-ref', '--format=%(refname:short)', 'refs/heads').split('\n');
    return { base: git(this.f.remote, 'rev-parse', 'refs/heads/main'), branches: refs, proposals: structuredClone(this.proposals) };
  }
  async acquire(p, base, owner) {
    this.calls.push('acquire');
    const result = spawnSync('git', ['-C', this.f.remote, 'update-ref', `refs/heads/${CUSTODY}`, base, '0'.repeat(40)], { encoding: 'utf8' });
    assert.equal(result.status, 0, 'custody occupied'); this.owner = owner;
  }
  async release(p, owner) { assert.equal(owner, this.owner); git(this.f.remote, 'update-ref', '-d', `refs/heads/${CUSTODY}`, this.f.base); this.calls.push('release'); this.owner = null; }
  async createBranch(p, proposal, built) {
    this.calls.push('branch');
    const head = git(built.directory, 'rev-parse', 'HEAD');
    git(built.directory, 'push', '--quiet', `--force-with-lease=refs/heads/${proposal.branch}:`, this.f.remote, `${head}:refs/heads/${proposal.branch}`);
    if (this.unknownBranch) throw new Error('unknown branch response');
    return head;
  }
  async createProposal(p, proposal, built, head) {
    this.calls.push('proposal'); const pr = { number: this.proposals.length + 1, branch: proposal.branch, head, base: proposal.base, state: 'open', merged: false };
    this.proposals.push(pr);
    if (this.unknownProposal) throw new Error('unknown proposal response');
    return pr;
  }
}
function planned(f, extra = {}) { return plan({ ...f, policy: f.policy, ...extra }); }
function validated(f, p = planned(f)) {
  const directory = join(f.home, `candidate-${f.count = (f.count ?? 0) + 1}`);
  const built = candidate({ ...f, proposal: p, policy: f.policy, directory });
  // The post-review journey executes the complete real candidate suite once.
  // Other state-machine cases model the validation handoff, not hosted CI.
  if (f.proveCandidate && !f.provedCandidate) {
    const home = join(f.home, 'candidate-home'); mkdirSync(home, { recursive: true });
    const env = { PATH: process.env.PATH, HOME: home, LANG: 'en_US.UTF-8' };
    const commands = [ ['scripts/check-workboard-capabilities.mjs', '--repo', directory],
      ['--test', '--test-concurrency=2', ...git(directory, 'ls-files', 'tests/*.test.mjs').split('\n').filter(Boolean)] ];
    for (const args of commands) {
      const checked = spawnSync(process.execPath, args, { cwd: directory, env, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
      evidence('actual-candidate-command', { args, status: checked.status, stdout: checked.stdout, stderr: checked.stderr });
      assert.equal(checked.status, 0, checked.stderr + checked.stdout);
    }
    f.provedCandidate = true;
  }
  return { base: p.base, publication: p.publication, key: p.key, tree: built.tree, success: true };
}
async function send(f, transport, extra = {}) {
  return publish({ ...f, policy: f.policy, validated: validated(f), transport, currentSnapshot: async () => f.snapshot, ...extra });
}
function evidence(name, data) { if (process.env.WOC_UPDATE_TRANSCRIPT) process.stdout.write(`ACCEPTANCE ${name}\n${json(data)}`); }

coreTest('approved default-off and notes-only policy never publishes or requires a baseline', t => {
  const f = fixture(t);
  const off = JSON.parse(readFileSync(join(root, 'templates/workboard-update-policy.json')));
  assert.equal(enabled(off, 'weekly'), false); assert.equal(planned(f, { policy: off }).status, 'INACTIVE');
  assert.equal(enabled({ ...f.policy, paused: true }, 'manual'), false);
  assert.equal(enabled({ ...f.policy, cadence: 'manual' }, 'weekly'), false);
  assert.throws(() => validatePolicy({ ...f.policy, opt_in: false }), /opt-in/);
  const notes = planned(f, { policy: { ...f.policy, mode: 'notes' } });
  assert.equal(notes.status, 'NOTES'); assert.equal(notes.patch, ''); assert.equal(notes.activation_authorized, false);
  assert.equal(enabled(f.policy, 'manual'), true); assert.equal(enabled(f.policy, 'weekly'), true);
  const invalid = spawnSync(process.execPath, [join(root, 'scripts/workboard-update.mjs'), 'prepare', '--snapshot', f.snapshot], { encoding: 'utf8' });
  assert.equal(invalid.status, 2); assert.equal(JSON.parse(invalid.stderr).patch, '');
  evidence('off-and-notes', { off: planned(f, { policy: off }), notes });
});

coreTest('approved compatible update publishes verified files and pin once, preserves private bytes/modes, and rollback restores both', async t => {
  const f = fixture(t); f.proveCandidate = Boolean(process.env.WOC_UPDATE_PROOF);
  const transport = new LocalTransport(f); const before = git(f.repo, 'rev-parse', 'HEAD^{tree}');
  const result = await send(f, transport);
  assert.equal(result.status, 'PROPOSED'); assert.equal(result.activation_authorized, false); assert.equal(result.merge_authorized, false);
  assert.ok(result.paths.includes(PIN)); assert.ok(result.paths.includes('README.md'));
  assert.equal(git(f.remote, 'show', `${result.head}:${PIN}`), json(makePin(f.second, f.snapshot)).trim());
  assert.equal(git(f.remote, 'ls-tree', result.head, '--', 'scripts/check-workboard-target-lock.mjs').split(' ')[0], '100755');
  assert.equal(git(f.remote, 'diff', f.base, result.head, '--', 'AGENTS.md', 'STRATEGY.md', 'projects.yaml', POLICY), '');
  assert.equal((await send(f, transport)).status, 'WAIT_OPEN'); assert.equal(transport.calls.filter(x => x === 'proposal').length, 1);
  git(f.repo, 'fetch', '--quiet', f.remote, result.head); git(f.repo, 'checkout', '--quiet', '--detach', result.head);
  git(f.repo, 'revert', '--no-edit', result.head);
  assert.equal(git(f.repo, 'rev-parse', 'HEAD^{tree}'), before);
  assert.equal(planned(f).status, 'PLANNED');
  const smoke = spawnSync(process.execPath, [join(f.repo, 'scripts/check-workboard-capabilities.mjs'), '--repo', f.repo], { encoding: 'utf8' });
  assert.equal(smoke.status, 0, smoke.stderr); assert.equal(git(f.repo, 'status', '--porcelain'), '');
  transport.proposals[0].state = 'closed'; transport.proposals[0].merged = true;
  assert.equal(reconcile(f.policy, f.target, await transport.observe()).status, 'ALREADY_PROPOSED');
  const body = proposalBody(f.policy, planned(f), { paths: result.paths, tree: result.tree });
  assert.ok(body.includes(f.policy.merger)); assert.ok(body.includes(f.policy.brief)); assert.ok(body.includes('Rollback:'));
  evidence('proposal-and-rollback', { result, repeated: 'WAIT_OPEN', rollback: 'exact prior tree including pin and modes restored; merged target remains suppressed' });
});

coreTest('approved refusal, replay, open-reviewer-edits and explicit reauthorization remain durable', async t => {
  const f = fixture(t); const transport = new LocalTransport(f); const first = await send(f, transport);
  transport.proposals[0].head = f.base;
  assert.equal((await send(f, transport)).status, 'WAIT_OPEN');
  transport.proposals[0].state = 'closed';
  assert.equal((await send(f, transport)).status, 'DECLINED');
  assert.equal(transport.calls.filter(x => x === 'proposal').length, 1);
  f.policy = { ...f.policy, reauthorizations: [{ commit: f.target, attempt: 1 }] };
  const second = await send(f, transport);
  assert.equal(second.status, 'PROPOSED'); assert.notEqual(second.key, first.key);
  assert.equal((await send(f, transport)).status, 'WAIT_OPEN');
  evidence('decline-and-reauthorize', { declined: first.key, reauthorized: second.key, proposals: transport.proposals.length });
});

coreTest('approved unknown writes are never replayed and concurrent writers preserve custody', async t => {
  const f = fixture(t); const transport = new LocalTransport(f); transport.unknownBranch = true;
  await assert.rejects(send(f, transport), /unknown branch/);
  assert.equal((await send(f, transport)).status, 'UNKNOWN_RESULT');
  assert.equal(transport.calls.filter(x => x === 'branch').length, 1);
  assert.ok(git(f.remote, 'show-ref', `refs/heads/${CUSTODY}`));
  const g = fixture(t); const a = new LocalTransport(g); const b = new LocalTransport(g);
  await a.acquire(g.policy, g.base, 'first');
  await assert.rejects(send(g, b), /custody occupied/); assert.equal(b.calls.includes('branch'), false);
  await a.release(g.policy, 'first');
  const h = fixture(t); const c = new LocalTransport(h); c.unknownProposal = true;
  await assert.rejects(send(h, c), /unknown proposal/);
  assert.equal((await send(h, c)).status, 'WAIT_OPEN'); assert.equal(c.calls.filter(x => x === 'proposal').length, 1);
  evidence('unknown-and-custody', { unknownBranch: transport.calls, unknownProposal: c.calls, concurrent: 'second writer created no branch' });
});

coreTest('approved stale base, changed channel and forged candidate validation cannot publish', async t => {
  const f = fixture(t); const transport = new LocalTransport(f); const v = validated(f);
  await assert.rejects(send(f, transport, { validated: { ...v, tree: '0'.repeat(40) } }), /tree differs/);
  assert.equal(transport.calls.includes('branch'), false);
  await assert.rejects(send(f, transport, { validated: { ...v, success: false } }), /validation failed/);
  await assert.rejects(send(f, transport, { currentSnapshot: async () => f.p1 }), /channel changed/);
  assert.equal(transport.calls.includes('branch'), false);
  git(f.remote, 'update-ref', 'refs/heads/main', baseline, f.base);
  await assert.rejects(send(f, transport), /stale board base/);
  assert.throws(() => candidate({ ...f, proposal: planned(f), policy: f.policy, directory: join(f.repo, 'unsafe-candidate') }), /source repositor/);
  assert.equal(existsSync(join(f.repo, 'unsafe-candidate')), false);
  const alias = join(f.home, 'board-alias'); symlinkSync(f.repo, alias, 'dir');
  assert.throws(() => candidate({ ...f, proposal: planned(f), policy: f.policy, directory: join(alias, 'unsafe-parent', 'candidate') }));
  assert.equal(existsSync(join(f.repo, 'unsafe-parent')), false);
  const p = planned(f); p.patch += '\n';
  assert.throws(() => candidate({ ...f, proposal: p, policy: f.policy, directory: join(f.home, 'tamper') }), /digest mismatch/);
  const forged = planned(f);
  forged.patch += 'diff --git a/projects.yaml b/projects.yaml\n--- a/projects.yaml\n+++ b/projects.yaml\n@@ -1 +1 @@\n-private-binding: untouched\n+private-binding: unauthorized\n';
  forged.patch_sha256 = digest(forged.patch);
  assert.throws(() => candidate({ ...f, proposal: forged, policy: f.policy, directory: join(f.home, 'protected') }), /allowlist/);
  evidence('stale-and-tamper', { calls: transport.calls, rejected: ['false validation', 'wrong tree', 'changed channel', 'stale base', 'patch tamper'] });
});

coreTest('approved drift, protected paths, missing pin and unsafe runtime fail before publication', t => {
  const f = fixture(t);
  assert.throws(() => planned(f, { policy: { ...f.policy, protected_paths: ['README.md'] } }), /protected release path/);
  put(f.repo, 'README.md', 'Private customization\n'); commit(f.repo);
  const drift = planned(f); assert.equal(drift.status, 'BLOCKED'); assert.ok(drift.blockers.includes('accepted_baseline_drift'));
  git(f.repo, 'revert', '--no-edit', 'HEAD');
  put(f.repo, '.workboard-update/readiness.json', json({ identity: 'conflicting' })); commit(f.repo);
  assert.throws(() => planned(f), /custody/); git(f.repo, 'revert', '--no-edit', 'HEAD');
  git(f.repo, 'rm', '-q', PIN); commit(f.repo); assert.throws(() => planned(f), /tracked pin/);
  evidence('protected-and-drift', { drift, other: ['protected path', 'conflicting authority', 'missing reviewed pin'] });
});

coreTest('approved withdrawal and intervening migration leave the entire proposal empty', t => {
  const f = fixture(t);
  f.snapshot = publishIndex(f, [f.first, f.second, { schema_version: 1, kind: 'withdrawal', sequence: 3,
    previous_entry_sha256: entryDigest(f.second), target_sequence: 2, reason: 'Regression under review.', source_reference: f.second.source_reference }]);
  const withdrawn = planned(f); assert.equal(withdrawn.status, 'BLOCKED'); assert.ok(withdrawn.blockers.some(x => x.startsWith('withdrawn_release:')));
  const breaking = fixture(t, 'behavior-change'); const migration = planned(breaking);
  assert.equal(migration.status, 'BLOCKED'); assert.ok(migration.blockers.includes('migration_required:2:behavior-change'));
  evidence('withdrawal-and-migration', { withdrawn, migration });
});

coreTest('approved merger gate rejects absent or failed head-bound CI and non-author QA', async t => {
  const f = fixture(t); const proposal = { head: f.target, base: f.base };
  const receipt = `NON-AUTHOR QA ${f.target}: PASS\nVerifier: independent-reviewer`;
  const observation = { head: f.target, base: f.base, author: 'builder', open_proposals: 1, mergeable: true,
    checks: [{ name: 'test', head: f.target, status: 'completed', conclusion: 'success', source: 'github-actions' }] };
  const ready = readiness({ policy: f.policy, proposal, observation, receipt });
  assert.equal(ready.status, 'READY_FOR_NAMED_MERGER'); assert.equal(ready.merge_authorized, false);
  for (const bad of [{ checks: [] }, { base: baseline }, { head: baseline }, { open_proposals: 2 }, { mergeable: null },
    ...['skipped', 'failure', 'cancelled', null].map(conclusion => ({ checks: [{ ...observation.checks[0], conclusion }] })),
    { checks: [{ ...observation.checks[0], head: baseline }] }, { checks: [{ ...observation.checks[0], source: 'other-app' }] }]) {
    assert.equal(readiness({ policy: f.policy, proposal, observation: { ...observation, ...bad }, receipt }).status, 'BLOCKED');
  }
  for (const text of [receipt.replace(f.target, baseline), receipt.replace('independent-reviewer', 'builder'), '']) {
    assert.equal(readiness({ policy: f.policy, proposal, observation, receipt: text }).status, 'BLOCKED');
  }
  const scoped = new GitHubTransport(f.policy.board, 'disposable-not-a-credential');
  await assert.rejects(scoped.observe({ ...f.policy, board: 'other/board' }), /scope mismatch/);
  evidence('readiness', { ready, observed: 'fixture host observations, not hosted CI proof; missing/stale/skipped/failed/self-QA cases blocked' });
});

coreTest('approved scoped REST adapter constructs real Git objects and authenticates hosted readiness observations offline', async t => {
  const f = fixture(t); const transport = new OfflineGitHub(f, fixtureEnv);
  transport.publicBoard = true;
  await assert.rejects(send(f, transport), /private board/);
  assert.equal(transport.requests.some(x => x.method !== 'GET'), false);
  transport.publicBoard = false;
  const result = await send(f, transport);
  assert.equal(result.status, 'PROPOSED'); assert.equal(transport.pulls.length, 1);
  assert.equal(git(f.remote, 'rev-parse', `${result.head}^{tree}`), result.tree);
  const p = planned(f); const expected = { ...p, tree: result.tree };
  transport.checks = [{ name: 'test', head_sha: result.head, status: 'completed', conclusion: 'success', app: { slug: 'github-actions' } }];
  const qa = { user: { login: 'independent-reviewer' }, body: `NON-AUTHOR QA ${result.head}: PASS\nVerifier: independent-reviewer` };
  transport.comments = [qa];
  const observed = await transport.review(f.policy, 1, expected);
  assert.equal(readiness({ policy: f.policy, ...observed }).status, 'READY_FOR_NAMED_MERGER');
  transport.comments = [{ ...qa, user: { login: 'impersonator' } }];
  await assert.rejects(transport.review(f.policy, 1, expected), /authenticated/);
  transport.comments = [qa, { ...qa, body: qa.body.replace(': PASS', ': FAIL') }];
  await assert.rejects(transport.review(f.policy, 1, expected), /authenticated/);
  transport.comments = [qa];
  transport.pulls[0].head.sha = baseline;
  await assert.rejects(transport.review(f.policy, 1, expected), /tree|parent/);
  assert.equal(transport.requests.some(x => x.path.includes('/merge')), false);
  assert.equal(transport.requests.filter(x => x.method === 'POST' && x.path === '/pulls').length, 1);
  evidence('rest-and-authenticated-qa', { result, requests: transport.requests,
    observed: 'real local Git trees from REST request bytes; fixture HTTP/CI/QA service observations, no GitHub writes' });
});
