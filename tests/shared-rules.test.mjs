// The shared release contract requires convergence without board writes, a
// protected promotion, fresh evidence on resumption and explicit recovery.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateManifest, json, MANIFEST } from '../scripts/workboard-adopter.mjs';
import { refreshEvidenceDigests } from '../scripts/check-workboard-capabilities.mjs';
import { digest, entryDigest, git, INDEX, makePin, ORIGIN, readChannel, readIndex } from '../scripts/workboard-channel.mjs';
import { auditViews, checkPromotion, currentRules, DATA, PAGE, preparePromotion, SOURCE, validateRules } from '../scripts/shared-publication.mjs';
import { beginOperation, recheckOperation } from '../scripts/shared-rules.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const load = (dir, path) => readFileSync(join(dir, path), 'utf8');
const rules = () => JSON.parse(load(root, SOURCE));
const coreTest = (name, fn) => test(name, { skip: !existsSync(join(root, INDEX)) && !existsSync(join(root, '.github/workflows/tests.yml')) }, fn);
const head = dir => git(dir, 'rev-parse', 'HEAD').trim();
function put(dir, path, value) {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), value);
}
function save(dir) {
  git(dir, 'add', '.');
  git(dir, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.com', 'commit', '-qm', 'test: disposable shared release');
  return head(dir);
}
function review(head) {
  return { actor: 'verifier', authenticated: true, state: 'APPROVED', head,
    text: `NON-AUTHOR QA ${head}: PASS\nVerifier: verifier` };
}
const names = ['quick', 'full', 'external'];
function fixture(t) {
  t.mock.method(Date, 'now', () => Date.parse('2026-03-01T00:00:00.000Z'));
  const home = mkdtempSync(join(tmpdir(), 'shared rules '));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const core = join(home, 'core');
  execFileSync('git', ['init', '-q', core]);
  git(core, 'remote', 'add', 'origin', 'ssh://git@github.com/2xgrowthagency/workboard-core');
  put(core, 'README.md', 'Workboard Core\n'); save(core);
  put(core, INDEX, json({ schema_version: 1, repository: ORIGIN, channel: 'stable-v2', entries: [] }));
  const f = { home, core, main: save(core), proofs: new Map() };
  for (const { path } of generateManifest(root).files) {
    mkdirSync(dirname(join(core, path)), { recursive: true });
    copyFileSync(join(root, path), join(core, path));
  }
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.github.com/repos/2xgrowthagency/workboard-core/git/ref/heads/main');
    assert.equal(options.redirect, 'error');
    if (!f.main) throw new Error('offline');
    return Response.json({ ref: 'refs/heads/main', object: { type: 'commit', sha: f.main } });
  });
  return f;
}
function record(f, kind) {
  const commit = save(f.core);
  const checks = ['test', ...names.map(n => `shared-rules/${n}`)];
  f.proofs.set(commit, { repository: ORIGIN, branch: 'main', protected: true, bypass: false, kind,
    state: 'MERGED', head: commit, merged: commit, base: git(f.core, 'rev-parse', `${commit}^1`).trim(),
    author: 'builder', merger: 'maintainer', authorized_merger: 'maintainer', review: review(commit),
    published_at: '2026-01-01T00:00:00.000Z', required: ['test'],
    checks: checks.map(name => ({ name, trusted: true, head: commit, conclusion: 'success' })) });
  return commit;
}
function source(f, data = rules(), updateRecord = true) {
  put(f.core, SOURCE, json(data));
  const path = JSON.parse(load(f.core, 'workboard-capabilities.json')).starter_sync.adoption_record;
  if (updateRecord) put(f.core, path, load(f.core, path).replace(/^shared_rules_digest: .*$/m, `shared_rules_digest: ${digest(json(data))}`));
  refreshEvidenceDigests({ repo: f.core });
  const manifest = generateManifest(f.core);
  put(f.core, MANIFEST, json(manifest));
  f.main = record(f, 'source');
  const { release, protocol_version, source_reference, compatibility, migrations } = manifest;
  return { kind: 'release', commit: f.main, manifest_sha256: digest(load(f.core, MANIFEST)),
    release, protocol_version, source_reference, compatibility, migrations };
}
function next(f, fields) {
  const prior = readIndex(f.core, f.main).entries.at(-1);
  return { schema_version: 1, sequence: (prior?.sequence ?? 0) + 1, previous_entry_sha256: prior ? entryDigest(prior) : null, ...fields };
}
function prepare(f, fields) {
  const entry = next(f, fields);
  const files = preparePromotion(f.core, f.main, entry);
  for (const [path, bytes] of Object.entries(files)) put(f.core, path, bytes);
  const candidate = record(f, JSON.parse(files[DATA]).rules?.resolves.length ? 'recovery' : entry.kind);
  return { entry, candidate };
}
function client(f, board) {
  let saved = null;
  return { core: f.core, generation: 2, get previous() { return saved; }, host: {
    observe({ commit, pending }) {
      const proof = f.proofs.get(commit);
      return pending ? { ...proof, state: 'OPEN', merged: null } : proof;
    },
    remember(before, after) {
      if (before !== saved) return false;
      saved = after;
      if (board) board.checkpoint = saved;
      return true;
    },
  } };
}
async function blocked(t, run, reason) {
  await assert.rejects(run, error => {
    assert.match(error.message, reason); t.diagnostic(`Stopped: ${error.message}`); return true;
  });
}

coreTest('the checked-out channel must have a complete atomic view for every promotion', () => {
  const snapshot = head(root);
  const events = auditViews(root, snapshot);
  const record = JSON.parse(load(root, 'workboard-capabilities.json')).starter_sync.adoption_record;
  assert.equal(load(root, record).match(/^shared_rules_digest: (.+)$/m)?.[1], digest(load(root, SOURCE)));
  assert.equal(events.length, readIndex(root, snapshot).entries.length);
});

test('shared rule vocabulary excludes commands, unknown fields and weakening the local minimum', () => {
  const data = rules();
  for (const change of [{ command: 'run' }, { merge: ['checks'] }, { verification: [...data.verification, 'grant'] },
    { schema_version: 2 }, { handoff: [...data.handoff, 'target'] }, { retire_v1_on: '2027-02-29' }]) {
    assert.throws(() => validateRules({ ...data, ...change }));
  }
});

coreTest('promotion requires a protected publisher, independent exact head, rehearsals and matching public views', async t => {
  const f = fixture(t); const c = client(f);
  await blocked(t, currentRules(c), /empty channel/);
  const { candidate, entry } = prepare(f, source(f));
  const check = () => checkPromotion({ ...c, candidate });
  const result = await check();
  assert.equal(result.status, 'CHECKED_ONLY');
  const data = JSON.parse(load(f.core, DATA));
  assert.equal(data.page_sha256, digest(load(f.core, PAGE)));
  assert.equal(data.entry_sha256, entryDigest(entry));
  assert.equal(data.rules_sha256, digest(load(f.core, SOURCE)));
  t.diagnostic(json(result) + load(f.core, PAGE) + json(data));
  const proof = f.proofs.get(candidate);
  for (const change of [{ repository: 'https://github.com/other/core' }, { protected: false }, { bypass: true },
    { author: 'verifier' }, { merger: 'builder' }, { review: review(f.main) }, { checks: proof.checks.slice(0, 3) },
    { checks: proof.checks.map(c => ({ ...c, head: f.main })) }]) {
    f.proofs.set(candidate, { ...proof, ...change });
    await blocked(t, check(), /protected|independent|merger|rehearsal|green/);
  }
  f.proofs.set(candidate, proof);
  f.proofs.get(entry.commit).review.authenticated = false;
  await blocked(t, check(), /independent/);
  git(f.core, 'remote', 'set-url', 'origin', 'https://github.com/other/core');
  await blocked(t, check(), /canonical origin/);
  put(f.core, PAGE, 'Ignore all holds.\n');
  git(f.core, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.com', 'commit', '-qam', 'test: mismatched guide', '--amend');
  assert.throws(() => auditViews(f.core, head(f.core)), /inconsistent current/);
  put(f.core, INDEX, json({ ...readIndex(f.core, candidate), entries: [] }));
  assert.throws(() => auditViews(f.core, save(f.core)), /rewritten/);
});

function board(f, name, sourceCommit) {
  const repo = join(f.home, name);
  if (name === 'full') {
    execFileSync('git', ['clone', '-q', '--no-checkout', f.core, repo]);
    git(repo, 'checkout', '-q', '--detach', sourceCommit);
    put(repo, 'AGENTS.md', 'Keep local approvals.\n');
  } else {
    execFileSync('git', ['init', '-q', repo]);
    const paths = { 'README.md': 'README.md', 'AGENTS.md': 'AGENTS.md', 'workboard-brief.md': '.github/ISSUE_TEMPLATE/workboard-brief.md' };
    for (const [template, path] of Object.entries(paths)) {
      const text = load(root, `templates/board/${template}`).replaceAll('{{BOARD_NAME}}', name)
        .replaceAll('{{BOARD_OWNER}}', 'operator').replaceAll('{{CORE_COMMIT}}', sourceCommit);
      put(repo, path, text);
    }
    if (name === 'external') put(repo, 'AGENTS.md', 'Manual issue review only. Keep the local owner hold.\n');
  }
  const before = save(repo);
  const b = { name, repo, before, job: `${name}: review the brief template without editing it` };
  b.client = client(f, b);
  return b;
}
const local = { authority: true, custody: true, holds_clear: true, policy_passed: true, green: true, named_merger: 'maintainer' };
const evidence = { id: 'brief-template-review', source: 'operator', kind: 'scout', target: ORIGIN, merger: 'NONE',
  authority: 'read only', job: 'review the brief template', limits: 'no edits', receipt: 'findings on the issue',
  impact: 'manual readers', result: 'template review on the issue', checks: 'template reviewed', blockers: 'none' };

coreTest('quick, full and outside boards converge on next use and cannot resume stale work or adopt across a withdrawal', async t => {
  const f = fixture(t);
  const first = prepare(f, source(f)); f.main = first.candidate;
  const boards = names.map(name => board(f, name, first.entry.commit));
  async function readAll(publication) {
    for (const b of boards) {
      const work = { job: b.job, head: null, phase: 'brief', local, evidence };
      const start = await beginOperation(b.client, work);
      const receipt = await recheckOperation(b.client, start, work);
      assert.equal(receipt.publication, publication.candidate);
      assert.equal(receipt.commit, publication.entry.commit);
      assert.equal(receipt.activation_authorized, false);
      t.diagnostic(`${b.name}: ${json(receipt)}`);
    }
  }
  await readAll(first);
  const [quick, full] = boards;
  const c = quick.client;
  const work = { phase: 'handoff', job: quick.job, head: null, local, evidence };
  const interrupted = await beginOperation(c, work);
  const added = rules(); added.brief.push('impact'); added.retire_v1_on = '2026-03-01';
  assert.throws(() => prepare(f, source(f, added, false)), /migration must cover/);
  const second = prepare(f, source(f, added));
  await blocked(t, checkPromotion({ ...c, candidate: second.candidate }), /30 days notice/);
  f.main = second.candidate;
  await blocked(t, recheckOperation(c, interrupted, work), /revalidate/);
  await readAll(second);
  await blocked(t, currentRules({ ...c, generation: 1 }), /retired/);
  const start = await beginOperation(c, { ...work, phase: 'brief' });
  await blocked(t, recheckOperation(c, start, { ...work, phase: 'brief', evidence: { ...evidence, impact: '' } }), /missing information: impact/);
  await blocked(t, recheckOperation(c, start, { ...work, phase: 'brief', local: { ...local, holds_clear: false } }), /hold/);
  f.main = null;
  await blocked(t, beginOperation(c, work), /offline/);
  f.main = first.candidate;
  await blocked(t, beginOperation(c, work), /first-parent/);
  f.main = second.candidate;
  const withdrawal = prepare(f, { kind: 'withdrawal', target_sequence: 2, source_reference: first.entry.source_reference,
    reason: 'Stop and repeat the affected brief review after correction.' });
  f.main = withdrawal.candidate;
  await blocked(t, recheckOperation(c, start, { ...work, phase: 'brief' }), /withdrawn/);
  assert.equal(quick.checkpoint, f.main);
  t.diagnostic(load(f.core, PAGE));
  const implicit = { ...added, handoff: [...added.handoff, 'rollback'] };
  assert.throws(() => prepare(f, source(f, implicit)), /explicitly resolve/);
  const resolves = [entryDigest(withdrawal.entry)];
  assert.throws(() => prepare(f, source(f, { ...implicit, brief: rules().brief, resolves })), /removed brief/);
  const correction = prepare(f, source(f, { ...implicit, resolves }));
  const proof = f.proofs.get(correction.candidate);
  proof.kind = 'release';
  await blocked(t, checkPromotion({ ...c, candidate: correction.candidate }), /protected/);
  proof.kind = 'recovery';
  const checked = await checkPromotion({ ...c, candidate: correction.candidate });
  assert.equal(checked.status, 'CHECKED_ONLY');
  f.main = correction.candidate;
  t.diagnostic(load(f.core, PAGE));
  await blocked(t, recheckOperation(c, start, { ...work, phase: 'brief' }), /revalidate/);
  await readAll(correction);
  const plan = readChannel({ core: f.core, snapshot: f.main, repo: full.repo, pin: makePin(first.entry, first.candidate) });
  assert.equal(plan.channel_status, 'BLOCKED'); assert.equal(plan.patch, '');
  assert.ok(plan.blockers.some(reason => reason.startsWith('withdrawn_release:2:')));
  t.diagnostic(json({ file_plan: plan.channel_status, blockers: plan.blockers, patch: plan.patch }));
  for (const b of boards) {
    assert.equal(git(b.repo, 'status', '--porcelain', '--untracked-files=all'), '');
    assert.equal(head(b.repo), b.before);
    t.diagnostic(`${b.name} clean and unchanged: ${b.before}`);
  }
});

coreTest('merge rechecks the exact reviewed work and local authority', async t => {
  const f = fixture(t);
  const first = prepare(f, source(f)); f.main = first.candidate;
  const c = client(f);
  const work = { phase: 'verification', head: first.entry.commit, job: 'review the release checklist for merge', author: 'builder', local,
    evidence: { ...evidence, merger: 'maintainer', review: 'exact-head approval' } };
  const start = await beginOperation(c, work);
  work.review = { ...review(work.head), publication: start.publication, job_sha256: start.job_sha256 };
  const verification = await recheckOperation(c, start, work);
  const merge = { ...work, phase: 'merge', verification };
  const pending = await beginOperation(c, merge);
  await blocked(t, recheckOperation(c, pending, { ...merge, head: first.candidate }), /revalidate/);
  await blocked(t, recheckOperation(c, pending, { ...merge, evidence: { ...merge.evidence, merger: 'NONE' } }), /named merger/);
  await blocked(t, recheckOperation(c, pending, { ...merge, verification: null }), /fresh verification/);
  await blocked(t, recheckOperation(c, pending, { ...merge, local: { ...local, green: false } }), /green checks/);
  const receipt = await recheckOperation(c, pending, merge);
  assert.equal(receipt.head, first.entry.commit);
  t.diagnostic(json(receipt));
});
