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
const PROPOSALS_POLICY = { schema_version: 1, board: 'example/private-board', base: 'main', mode: 'proposals', cadence: 'weekly', paused: false,
  opt_in: true, owner: 'board-owner', shared_owner_login: false, merger: 'reviewed-merger', brief: 'https://github.com/example/private-board/issues/1',
  required_checks: ['test'], protected_paths: ['private'], reauthorizations: [] };
function ownerAcceptBody({ head, base, pr = 1, release, board = PROPOSALS_POLICY.board, owner = PROPOSALS_POLICY.owner, decision = 'ACCEPT' }) {
  return `OWNER ACCEPT ${head}: ${decision}\nBoard: ${board}\nBase: ${base}\nPR: #${pr}\nRelease: ${release}\nOwner: ${owner}`;
}
function ownerConfirmation({ head, base, pr = 1, release, board = PROPOSALS_POLICY.board, owner = PROPOSALS_POLICY.owner, channel = 'direct-human-review' }) {
  return { schema_version: 1, confirmed: true, board, base, pr, release, head, owner, channel };
}
const coreTest = (name, fn) => test(name, { skip: !existsSync(join(root, INDEX)) }, fn);
// Disposable fixtures must work without a developer's identity or OS guesses.
process.env.GIT_CONFIG_GLOBAL = process.platform === 'win32' ? 'NUL' : '/dev/null';
process.env.GIT_CONFIG_NOSYSTEM = '1';
// The candidate container may already supply safe.directory for the mounted checkout.
const slot = Number(process.env.GIT_CONFIG_COUNT ?? 0);
process.env.GIT_CONFIG_COUNT = String(slot + 1);
process.env[`GIT_CONFIG_KEY_${slot}`] = 'user.useConfigOnly';
process.env[`GIT_CONFIG_VALUE_${slot}`] = 'true';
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
function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'core-update-')); t.after(() => rmSync(home, { recursive: true, force: true }));
  const core = join(home, 'core'); execFileSync('git', ['clone', '-q', '--shared', '--no-checkout', root, core]); identity(core);
  git(core, 'checkout', '-qb', 'fixture', baseline);
  const f = { home, core }; f.first = entry(core, baseline); f.p1 = publishIndex(f, [f.first]);
  put(core, 'README.md', readFileSync(join(core, 'README.md'), 'utf8') + '\nReviewed update fixture.\n');
  chmodSync(join(core, 'scripts/check-workboard-target-lock.mjs'), 0o755);
  const caps = JSON.parse(readFileSync(join(core, 'workboard-capabilities.json')));
  caps.protocol_version = '2.0.1'; caps.compatibility.classification = 'backward-compatible';
  caps.starter_sync = { release: 'ST-026', commit: null, source_reference: 'https://github.com/2xgrowthagency/workboard-core/issues/61', adoption_record: 'docs/releases/st-026-stable-v2-channel.md' };
  put(core, caps.starter_sync.adoption_record, readFileSync(join(root, 'docs/releases/st-026-stable-v2-channel.md')));
  put(core, 'workboard-capabilities.json', json(caps)); refreshEvidenceDigests({ repo: core });
  put(core, 'workboard-adopter-release.json', json(generateManifest(core))); f.target = commit(core);
  f.second = entry(core, f.target, f.first); f.snapshot = publishIndex(f, [f.first, f.second]);
  const repo = join(home, 'board'); execFileSync('git', ['clone', '-q', '--no-hardlinks', '--no-checkout', core, repo]); identity(repo);
  git(repo, 'checkout', '-qb', 'main', baseline);
  put(repo, 'AGENTS.md', readFileSync(join(repo, 'AGENTS.md'), 'utf8') + '\nPrivate board instructions.\n');
  put(repo, 'STRATEGY.md', readFileSync(join(repo, 'STRATEGY.md'), 'utf8') + '\nPrivate board strategy.\n');
  put(repo, 'projects.yaml', 'private-binding: untouched\n');
  f.policy = structuredClone(PROPOSALS_POLICY);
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
  return { base: p.base, publication: p.publication, key: p.key, tree: built.tree, success: true };
}
async function send(f, transport, extra = {}) {
  return publish({ ...f, policy: f.policy, validated: validated(f), transport, currentSnapshot: async () => f.snapshot, ...extra });
}

coreTest('approved default-off and notes-only policy never publishes or requires a baseline', t => {
  const f = fixture(t);
  const off = JSON.parse(readFileSync(join(root, 'templates/workboard-update-policy.json')));
  assert.equal(enabled(off, 'weekly'), false); assert.equal(planned(f, { policy: off }).status, 'INACTIVE');
  assert.equal(enabled({ ...f.policy, paused: true }, 'manual'), false);
  assert.equal(enabled({ ...f.policy, cadence: 'manual' }, 'weekly'), false);
  assert.throws(() => validatePolicy({ ...f.policy, opt_in: false }), /opt-in/);
  assert.throws(() => validatePolicy({ ...f.policy, owner: null }), /accountable human board owner/);
  assert.throws(() => validatePolicy({ ...f.policy, owner: 'updater[bot]' }), /accountable human board owner/);
  assert.throws(() => validatePolicy({ ...f.policy, shared_owner_login: 'no' }), /invalid mode or opt-in/);
  assert.equal(off.owner, null); assert.equal(off.shared_owner_login, true);
  const notes = planned(f, { policy: { ...f.policy, mode: 'notes' } });
  assert.equal(notes.status, 'NOTES'); assert.equal(notes.patch, ''); assert.equal(notes.activation_authorized, false);
  assert.equal(enabled(f.policy, 'manual'), true); assert.equal(enabled(f.policy, 'weekly'), true);
  const invalid = spawnSync(process.execPath, [join(root, 'scripts/workboard-update.mjs'), 'prepare', '--snapshot', f.snapshot], { encoding: 'utf8' });
  assert.equal(invalid.status, 2); assert.equal(JSON.parse(invalid.stderr).patch, '');
});

coreTest('approved compatible update publishes verified files and pin once, preserves private bytes/modes, and rollback restores both', async t => {
  const f = fixture(t);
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
  assert.ok(body.includes(f.policy.owner)); assert.ok(body.includes(f.policy.merger)); assert.ok(body.includes(f.policy.brief));
  assert.ok(body.includes('OWNER ACCEPT <full 40-char PR head SHA>: ACCEPT'));
  assert.ok(body.includes('new, unedited issue comment')); assert.ok(body.includes('Rollback:'));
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
  assert.throws(() => candidate({ ...f, proposal: planned(f), policy: f.policy, directory: join(alias, 'candidate') }), /source repositor/);
  assert.equal(existsSync(join(f.repo, 'candidate')), false);
  const p = planned(f); p.patch += '\n';
  assert.throws(() => candidate({ ...f, proposal: p, policy: f.policy, directory: join(f.home, 'tamper') }), /digest mismatch/);
  const forged = planned(f);
  forged.patch += 'diff --git a/projects.yaml b/projects.yaml\n--- a/projects.yaml\n+++ b/projects.yaml\n@@ -1 +1 @@\n-private-binding: untouched\n+private-binding: unauthorized\n';
  forged.patch_sha256 = digest(forged.patch);
  assert.throws(() => candidate({ ...f, proposal: forged, policy: f.policy, directory: join(f.home, 'protected') }), /allowlist/);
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
});

coreTest('approved withdrawal leaves the entire proposal empty', t => {
  const f = fixture(t);
  f.snapshot = publishIndex(f, [f.first, f.second, { schema_version: 1, kind: 'withdrawal', sequence: 3,
    previous_entry_sha256: entryDigest(f.second), target_sequence: 2, reason: 'Regression under review.', source_reference: f.second.source_reference }]);
  const withdrawn = planned(f); assert.equal(withdrawn.status, 'BLOCKED'); assert.ok(withdrawn.blockers.some(x => x.startsWith('withdrawn_release:')));
});

coreTest('approved merger gate rejects absent or failed head-bound CI, non-author QA and owner acceptance', async () => {
  const f = { target: 'a'.repeat(40), base: 'b'.repeat(40), release: 'c'.repeat(40), policy: PROPOSALS_POLICY };
  const proposal = { head: f.target, base: f.base, number: 1, release: f.release };
  const receipt = `NON-AUTHOR QA ${f.target}: PASS\nVerifier: independent-reviewer`;
  const observation = { head: f.target, base: f.base, author: 'builder', qa_actor: 'independent-reviewer',
    open_proposals: 1, mergeable: true, checks: [{ name: 'test', head: f.target, status: 'completed', conclusion: 'success', source: 'github-actions' }] };
  const ownerRecords = [{ kind: 'comment', actor: f.policy.owner, actorType: 'User', viaApp: false, edited: false, authenticated: true,
    text: ownerAcceptBody({ head: f.target, base: f.base, pr: 1, release: f.release }) }];
  const ready = readiness({ policy: f.policy, proposal, observation, receipt, ownerRecords });
  assert.equal(ready.status, 'READY_FOR_NAMED_MERGER'); assert.equal(ready.merge_authorized, false); assert.equal(ready.merger_action, null);
  for (const bad of [{ checks: [] }, { base: baseline }, { head: baseline }, { open_proposals: 2 }, { mergeable: null },
    ...['skipped', 'failure', 'cancelled', null].map(conclusion => ({ checks: [{ ...observation.checks[0], conclusion }] })),
    { checks: [{ ...observation.checks[0], head: baseline }] }, { checks: [{ ...observation.checks[0], source: 'other-app' }] }]) {
    assert.equal(readiness({ policy: f.policy, proposal, observation: { ...observation, ...bad }, receipt, ownerRecords }).status, 'BLOCKED');
  }
  for (const text of [receipt.replace(f.target, baseline), receipt.replace('independent-reviewer', 'builder'), '']) {
    assert.equal(readiness({ policy: f.policy, proposal, observation, receipt: text, ownerRecords }).status, 'BLOCKED');
  }
  // Missing, forged, bot/app, stale, revoked and unconfirmed shared-login owner consent block even when CI and QA pass.
  assert.ok(readiness({ policy: f.policy, proposal, observation, receipt, ownerRecords: [] }).blockers.includes('owner_acceptance_required'));
  assert.ok(readiness({ policy: f.policy, proposal, observation, receipt,
    ownerRecords: [{ ...ownerRecords[0], actor: 'impersonator' }] }).blockers.includes('forged_owner_acceptance'));
  assert.ok(readiness({ policy: f.policy, proposal, observation, receipt,
    ownerRecords: [{ ...ownerRecords[0], viaApp: true }] }).blockers.includes('unprovable_owner_intent'));
  assert.ok(readiness({ policy: f.policy, proposal, observation, receipt,
    ownerRecords: [{ ...ownerRecords[0], text: ownerAcceptBody({ head: baseline, base: f.base, pr: 1, release: f.release }) }] })
    .blockers.includes('stale_or_mismatched_owner_acceptance'));
  assert.ok(readiness({ policy: f.policy, proposal, observation, receipt,
    ownerRecords: [...ownerRecords, { ...ownerRecords[0], text: `OWNER ACCEPT ${f.target}: REVOKE` }] })
    .blockers.includes('owner_acceptance_revoked'));
  const sharedPolicy = { ...f.policy, shared_owner_login: true };
  assert.ok(readiness({ policy: sharedPolicy, proposal, observation, receipt, ownerRecords })
    .blockers.includes('separate_owner_confirmation_required'));
  const sharedReady = readiness({ policy: sharedPolicy, proposal, observation, receipt, ownerRecords,
    separateConfirmation: ownerConfirmation({ head: f.target, base: f.base, pr: 1, release: f.release }) });
  assert.equal(sharedReady.status, 'READY_FOR_NAMED_MERGER');
  assert.equal(sharedReady.separate_confirmation_recorded, true);
  assert.equal(sharedReady.separate_confirmation_authenticated, false);
  assert.equal(sharedReady.merger_action, 'confirm_directly_with_owner_before_merge');
  // Even with shared_owner_login: false, PR opened by the owner login requires separate confirmation.
  const sameAuthor = { ...observation, author: f.policy.owner };
  assert.ok(readiness({ policy: f.policy, proposal, observation: sameAuthor, receipt, ownerRecords })
    .blockers.includes('separate_owner_confirmation_required'));
  assert.equal(readiness({ policy: f.policy, proposal, observation: sameAuthor, receipt, ownerRecords,
    separateConfirmation: ownerConfirmation({ head: f.target, base: f.base, pr: 1, release: f.release }) }).status, 'READY_FOR_NAMED_MERGER');
  const scoped = new GitHubTransport(f.policy.board, 'disposable-not-a-credential');
  await assert.rejects(scoped.observe({ ...f.policy, board: 'other/board' }), /scope mismatch/);
});

coreTest('approved scoped REST adapter constructs real Git objects and authenticates hosted readiness and owner acceptance offline', async t => {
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
  const qa = { user: { login: 'independent-reviewer', type: 'User' }, body: `NON-AUTHOR QA ${result.head}: PASS\nVerifier: independent-reviewer` };
  const ownerAccept = { user: { login: f.policy.owner, type: 'User' }, performed_via_github_app: null,
    created_at: '2026-12-28T00:00:00Z', updated_at: '2026-12-28T00:00:00Z',
    body: ownerAcceptBody({ head: result.head, base: f.base, pr: 1, release: p.pin.commit }) };
  // Passing CI and QA without owner acceptance stays BLOCKED.
  transport.comments = [qa];
  const withoutOwner = await transport.review(f.policy, 1, expected);
  assert.equal(readiness({ policy: f.policy, ...withoutOwner }).status, 'BLOCKED');
  assert.ok(readiness({ policy: f.policy, ...withoutOwner }).blockers.includes('owner_acceptance_required'));
  // An edited owner comment (e.g. modified by a write-access token) is rejected as unprovable.
  transport.comments = [qa, { ...ownerAccept, updated_at: '2026-12-28T00:05:00Z' }];
  const editedComment = await transport.review(f.policy, 1, expected);
  assert.ok(readiness({ policy: f.policy, ...editedComment }).blockers.includes('unprovable_owner_intent'));
  // Missing user.type is not treated as a human user.
  transport.comments = [qa, { ...ownerAccept, user: { login: f.policy.owner } }];
  const missingUserType = await transport.review(f.policy, 1, expected);
  assert.ok(readiness({ policy: f.policy, ...missingUserType }).blockers.includes('unprovable_owner_intent'));
  // PR reviews cannot accept (GitHub omits performed_via_github_app on reviews).
  transport.comments = [qa];
  transport.reviews = [{ user: { login: f.policy.owner, type: 'User' }, state: 'APPROVED', commit_id: result.head, body: ownerAccept.body }];
  const reviewOnlyAccept = await transport.review(f.policy, 1, expected);
  assert.ok(readiness({ policy: f.policy, ...reviewOnlyAccept }).blockers.includes('unprovable_owner_intent'));
  transport.reviews = [];
  // Authenticated unedited owner acceptance comment on exact board, base, PR, release and head passes.
  transport.comments = [qa, ownerAccept];
  const observed = await transport.review(f.policy, 1, expected);
  assert.equal(readiness({ policy: f.policy, ...observed }).status, 'READY_FOR_NAMED_MERGER');
  // Owner CHANGES_REQUESTED review revokes acceptance, and dismissing it does not revive acceptance.
  transport.reviews = [{ user: { login: f.policy.owner, type: 'User' }, state: 'CHANGES_REQUESTED', commit_id: result.head, body: 'Pause update.' }];
  const revoked = await transport.review(f.policy, 1, expected);
  assert.ok(readiness({ policy: f.policy, ...revoked }).blockers.includes('owner_acceptance_revoked'));
  transport.reviews = [{ user: { login: f.policy.owner, type: 'User' }, state: 'DISMISSED', commit_id: result.head, body: 'Pause update.' }];
  const dismissed = await transport.review(f.policy, 1, expected);
  assert.ok(readiness({ policy: f.policy, ...dismissed }).blockers.includes('owner_acceptance_revoked'));
  transport.reviews = [];
  // Forged QA or conflicting QA still fails closed.
  transport.comments = [{ ...qa, user: { login: 'impersonator' } }, ownerAccept];
  await assert.rejects(transport.review(f.policy, 1, expected), /authenticated/);
  transport.comments = [qa, { ...qa, body: qa.body.replace(': PASS', ': FAIL') }, ownerAccept];
  await assert.rejects(transport.review(f.policy, 1, expected), /authenticated/);
  // Changed proposal head invalidates prior validation and owner acceptance.
  transport.comments = [qa, ownerAccept];
  transport.pulls[0].head.sha = baseline;
  await assert.rejects(transport.review(f.policy, 1, expected), /tree|parent/);
  assert.equal(transport.requests.some(x => x.path.includes('/merge')), false);
  assert.equal(transport.requests.filter(x => x.method === 'POST' && x.path === '/pulls').length, 1);
  // Rollback PR is verified through the manual check-owner-acceptance CLI on a real reverted commit.
  git(f.repo, 'fetch', '--quiet', f.remote, result.head);
  git(f.repo, 'checkout', '--quiet', '--detach', result.head);
  git(f.repo, 'revert', '--no-edit', result.head);
  const rollbackHead = git(f.repo, 'rev-parse', 'HEAD');
  const acceptCli = join(root, 'scripts/check-owner-acceptance.mjs');
  const staleRollback = spawnSync(process.execPath, [acceptCli, '--text', ownerAccept.body,
    '--board', f.policy.board, '--base', result.head, '--pr', '2', '--release', baseline,
    '--expected-head', rollbackHead, '--owner', f.policy.owner, '--actor', f.policy.owner,
    '--actor-type', 'User', '--via-app', 'false', '--edited', 'false', '--shared-login', 'false'], { encoding: 'utf8' });
  assert.equal(staleRollback.status, 1);
  assert.match(staleRollback.stderr, /stale_or_mismatched_owner_acceptance/);
  const freshRollback = spawnSync(process.execPath, [acceptCli, '--text',
    ownerAcceptBody({ head: rollbackHead, base: result.head, pr: 2, release: baseline }),
    '--board', f.policy.board, '--base', result.head, '--pr', '2', '--release', baseline,
    '--expected-head', rollbackHead, '--owner', f.policy.owner, '--actor', f.policy.owner,
    '--actor-type', 'User', '--via-app', 'false', '--edited', 'false', '--shared-login', 'false'], { encoding: 'utf8' });
  assert.equal(freshRollback.status, 0, freshRollback.stderr);
  assert.match(freshRollback.stdout, /OWNER_ACCEPTANCE_STATUS=VALID/);
});
