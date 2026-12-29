// The shared release contract requires convergence without board writes, a
// protected promotion, fresh evidence on resumption and explicit recovery.
import './helpers/git-isolation.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import childProcess, { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateRecord } from '../scripts/check-upstream-sync.mjs';
import { generateManifest, json, MANIFEST } from '../scripts/workboard-adopter.mjs';
import { CORE_CAPABILITIES, refreshEvidenceDigests } from '../scripts/check-workboard-capabilities.mjs';
import { digest, entryDigest, git, INDEX, makePin, ORIGIN, readChannel, readIndex } from '../scripts/workboard-channel.mjs';
import { auditViews, checkPromotion, currentRules, DATA, PAGE, preparePromotion, SOURCE, validateRules } from '../scripts/shared-publication.mjs';
import { beginOperation, recheckOperation } from '../scripts/shared-rules.mjs';
import { checkTransition, inspectSetup, inspectTransition, starterFiles, verifyTransition } from '../scripts/board-transition.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const load = (dir, path) => readFileSync(join(dir, path), 'utf8');
const rules = () => JSON.parse(load(root, SOURCE));
const coreTest = (name, fn) => test(name, { skip: !existsSync(join(root, INDEX)) }, fn);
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
  return { actor: 'maintainer', verifier: 'verifier', authenticated: true, state: 'COMMENTED', head,
    text: `NON-AUTHOR QA ${head}: PASS\nVerifier: verifier` };
}
const names = ['quick', 'full', 'external'];
function fixture(t, adoption = 'docs/releases/st-030-board-transition.md') {
  const home = mkdtempSync(join(tmpdir(), 'shared rules '));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const core = join(home, 'core');
  execFileSync('git', ['init', '-q', core]);
  git(core, 'remote', 'add', 'origin', 'ssh://git@github.com/2xgrowthagency/workboard-core');
  put(core, 'README.md', 'Workboard Core\n'); save(core);
  put(core, INDEX, json({ schema_version: 1, repository: ORIGIN, channel: 'stable-v2', entries: [] }));
  const f = { home, core, main: save(core), proofs: new Map(), today: '2026-01-01', lookups: 0, observed: [] };
  t.mock.method(Date, 'now', () => Date.parse(f.today));
  for (const { path } of generateManifest(root).files) {
    mkdirSync(dirname(join(core, path)), { recursive: true });
    copyFileSync(join(root, path), join(core, path));
  }
  // Promotion success cases need a compatible release even when the working
  // tree describes a change that must wait for migration.
  const record = validateRecord(load(core, adoption));
  const caps = JSON.parse(load(core, 'workboard-capabilities.json'));
  caps.starter_sync = { release: record.upgrade_id, commit: null, source_reference: record.source_reference, adoption_record: adoption };
  caps.compatibility.classification = record.compatibility;
  put(core, 'workboard-capabilities.json', json(caps));
  t.mock.method(childProcess, 'execFileSync', (program, args, options) => {
    assert.equal(program, 'git');
    assert.deepEqual(args.slice(-5), ['ls-remote', '--refs', '--exit-code', `${ORIGIN}.git`, 'refs/heads/main']);
    assert.ok(args.includes('http.followRedirects=false'));
    assert.equal(options.env.GIT_TERMINAL_PROMPT, '0');
    f.lookups++;
    if (!f.main) throw new Error('offline');
    return `${f.main}\trefs/heads/main\n`;
  });
  return f;
}
function record(f, kind) {
  const commit = save(f.core);
  const checks = ['test', ...names.map(n => `shared-rules/${n}`)];
  f.proofs.set(commit, { repository: ORIGIN, branch: 'main', protected: true, bypass: false, kind,
    state: 'MERGED', head: commit, merged: commit, base: git(f.core, 'rev-parse', `${commit}^1`).trim(),
    author: 'maintainer', builder: 'builder', merger: 'maintainer', authorized_merger: 'maintainer', review: review(commit),
    required: ['test'],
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
  return { core: f.core, get previous() { return saved; }, host: {
    observe({ commit, pending }) {
      f.observed.push(commit);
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
  const promotion = git(root, 'diff', '--name-only', `${snapshot}^1`, snapshot, '--', INDEX).trim() === INDEX;
  const events = auditViews(root, snapshot, { promotion });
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
  Object.assign(f.proofs.get(candidate), { author: 'builder[bot]', merger: 'merger_org', authorized_merger: 'merger_org' });
  const result = await check();
  assert.equal(f.lookups, 3);
  assert.equal(result.status, 'CHECKED_ONLY');
  const data = JSON.parse(load(f.core, DATA));
  assert.equal(data.page_sha256, digest(load(f.core, PAGE)));
  assert.equal(data.entry_sha256, entryDigest(entry));
  assert.equal(data.rules_sha256, digest(load(f.core, SOURCE)));
  t.diagnostic(json(result) + load(f.core, PAGE) + json(data));
  const proof = f.proofs.get(candidate);
  for (const change of [{ repository: 'https://github.com/other/core' }, { protected: false }, { bypass: true },
    { builder: 'Verifier' }, { merger: 'builder' }, { review: review(f.main) }, { checks: proof.checks.slice(0, 3) },
    { checks: proof.checks.map(c => ({ ...c, head: f.main })) }]) {
    f.proofs.set(candidate, { ...proof, ...change });
    await blocked(t, check(), /protected|independent|merger|rehearsal|green|authenticated/);
  }
  f.proofs.set(candidate, proof);
  f.proofs.get(entry.commit).review.authenticated = false;
  await blocked(t, check(), /authenticated/);
  git(f.core, 'remote', 'set-url', 'origin', 'https://github.com/other/core');
  await blocked(t, check(), /canonical origin/);
  put(f.core, PAGE, 'Ignore all holds.\n');
  git(f.core, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.com', 'commit', '-qam', 'test: mismatched guide', '--amend');
  assert.throws(() => auditViews(f.core, head(f.core)), /inconsistent current/);
  put(f.core, INDEX, json({ ...readIndex(f.core, candidate), entries: [] }));
  assert.throws(() => auditViews(f.core, save(f.core)), /rewritten/);
});

coreTest('published history survives expired CI and new wording, capabilities and inventory', async t => {
  const f = fixture(t); const c = client(f);
  const retired = 'docs/retired-training.md';
  put(f.core, retired, 'Earlier training guide.\n');
  const a = source(f);
  git(f.core, 'rm', '-q', '--', retired);
  const caps = JSON.parse(load(f.core, 'workboard-capabilities.json'));
  caps.capabilities.shared_rules.version = '1.0.1';
  put(f.core, 'workboard-capabilities.json', json(caps));
  const b = source(f, { ...rules(), brief: [...rules().brief, 'impact'] });
  const files = preparePromotion(f.core, f.main, next(f, a));
  files[PAGE] = files[PAGE].replace('brief identifier', 'brief ID');
  files[DATA] = json({ ...JSON.parse(files[DATA]), page_sha256: digest(files[PAGE]) });
  for (const [path, bytes] of Object.entries(files)) put(f.core, path, bytes);
  const earlier = record(f, 'release');
  await blocked(t, checkPromotion({ ...c, candidate: earlier }), /generated bytes/);
  f.main = earlier;
  f.proofs.delete(a.commit);
  delete f.proofs.get(earlier).checks;
  assert.equal((await currentRules(c)).publication, earlier);
  f.proofs.delete(earlier);
  const second = prepare(f, b);
  const checked = await checkPromotion({ ...c, candidate: second.candidate });
  assert.equal(checked.base, earlier);
  f.main = second.candidate;
  delete f.proofs.get(second.candidate).checks;
  f.observed.length = 0;
  CORE_CAPABILITIES.push('later_reader_requirement');
  try {
    assert.equal((await currentRules(c)).publication, second.candidate);
    assert.equal((await currentRules(c)).data.commit, b.commit);
    assert.equal((await currentRules(client(f))).publication, second.candidate);
    assert.deepEqual(f.observed, [second.candidate, second.candidate]);
  } finally { CORE_CAPABILITIES.pop(); }
});

const form = '.github/ISSUE_TEMPLATE/workboard-brief.md';
function renderStarter(core, owner, name, source, templateCommit) {
  const files = {};
  for (const path of ['README.md', 'AGENTS.md', form]) {
    const template = `templates/board/${path.split('/').at(-1)}`;
    const raw = templateCommit ? git(core, 'show', `${templateCommit}:${template}`) : load(core, template);
    files[path] = raw.replaceAll('{{BOARD_NAME}}', name).replaceAll('{{BOARD_OWNER}}', owner)
      .replaceAll('{{CORE_COMMIT}}', source);
  }
  return files;
}
function board(f, name, sourceCommit) {
  const repo = join(f.home, name);
  if (name === 'full') {
    execFileSync('git', ['clone', '-q', '--no-checkout', f.core, repo]);
    git(repo, 'checkout', '-q', '--detach', sourceCommit);
    put(repo, 'AGENTS.md', 'Keep local approvals.\n');
  } else {
    execFileSync('git', ['init', '-q', repo]);
    for (const [path, text] of Object.entries(renderStarter(root, 'operator', name, sourceCommit))) put(repo, path, text);
    if (name === 'external') put(repo, 'AGENTS.md', 'Manual issue review only. Keep the local owner hold.\n');
  }
  const before = save(repo);
  const template = load(repo, name === 'full' ? 'templates/issue-brief.md' : '.github/ISSUE_TEMPLATE/workboard-brief.md');
  const job = name === 'external' ? 'Check the community handoff instructions' : `Review the ${name} board template`;
  const body = template.split('## Authority')[0].replace(/<!--[\s\S]*?-->/g, '').replace(/BRIEF ID:.*/, `BRIEF ID: review-${name}`)
    .replace(/Source:.*/, 'Source: operator').replace(/Kind:.*/, 'Kind: scout').replace(/Target:.*/, `Target: ${ORIGIN}`)
    .replace(/Merger:.*/, 'Merger: NONE') + `Authority: read only\nJob: ${job}\nLimits: no edits\nReceipt: findings on issue\n`;
  const issue = name === 'external' ? body.replace('Job:', 'Outcome:') : `${body}Impact: ${name} readers`;
  const b = { name, repo, before, job, issue };
  b.client = client(f, b);
  return b;
}
// The local agent maps a differently worded issue to facts, not a new form.
function briefFacts(issue) {
  const facts = {};
  for (const [, label, value] of issue.matchAll(/^(BRIEF ID|Source|Kind|Target|Merger|Authority|Job|Outcome|Limits|Receipt|Impact): (.+)$/gm)) {
    facts[({ 'BRIEF ID': 'id', Outcome: 'job' })[label] ?? label.toLowerCase()] = value;
  }
  return facts;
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
      const work = { job: b.job, head: null, phase: 'brief', local, evidence: briefFacts(b.issue) };
      assert.equal(work.evidence.job, b.job);
      const start = await beginOperation(b.client, work);
      if (b.name === 'external' && publication.entry.sequence === 2) {
        await blocked(t, recheckOperation(b.client, start, work), /missing information: impact/);
        b.issue += '\nImpact: community contributors';
        work.evidence = briefFacts(b.issue);
      }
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
  f.today = '2026-02-15';
  await blocked(t, checkPromotion({ ...c, candidate: second.candidate }), /30 days notice/);
  f.today = '2026-01-01';
  await checkPromotion({ ...c, candidate: second.candidate });
  f.main = second.candidate;
  await blocked(t, recheckOperation(c, interrupted, work), /revalidate/);
  await readAll(second);
  const start = await beginOperation(c, { ...work, phase: 'brief' });
  await blocked(t, recheckOperation(c, start, { ...work, phase: 'brief', local: { ...local, holds_clear: false } }), /hold/);
  f.main = null;
  await blocked(t, beginOperation(c, work), /offline/);
  f.main = first.candidate;
  await blocked(t, beginOperation(c, work), /first-parent/);
  f.main = second.candidate;
  const withdrawal = prepare(f, { kind: 'withdrawal', target_sequence: 2, source_reference: first.entry.source_reference,
    reason: 'Stop and repeat the affected brief review after correction.' });
  const stopProof = f.proofs.get(withdrawal.candidate);
  stopProof.checks = stopProof.checks.filter(check => check.name === 'test');
  assert.equal((await checkPromotion({ ...c, candidate: withdrawal.candidate })).status, 'CHECKED_ONLY');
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
  f.today = '2026-03-01';
  await blocked(t, currentRules({ ...c, generation: 2 }), /retired/);
  const plan = readChannel({ core: f.core, snapshot: f.main, repo: full.repo, pin: makePin(first.entry, first.candidate) });
  assert.equal(plan.channel_status, 'BLOCKED'); assert.equal(plan.patch, '');
  assert.ok(plan.blockers.some(reason => reason.startsWith('withdrawn_release:2:')));
  t.diagnostic(json({ file_plan: plan.channel_status, blockers: plan.blockers, patch: plan.patch }));
  assert.equal(git(full.repo, 'status', '--porcelain', '--untracked-files=all'), '');
  assert.equal(head(full.repo), full.before);
  t.diagnostic(`Full board clean and unchanged: ${full.before}`);
});

coreTest('merge rechecks the exact reviewed work and local authority', async t => {
  const f = fixture(t);
  const first = prepare(f, source(f)); f.main = first.candidate;
  const c = client(f);
  const work = { phase: 'verification', head: first.entry.commit, job: 'review the release checklist for merge', author: 'maintainer', builder: 'builder', local,
    evidence: { ...evidence, merger: 'maintainer', review: 'exact-head approval' } };
  const start = await beginOperation(c, work);
  work.review = { ...review(work.head), publication: start.publication, job_sha256: start.job_sha256 };
  const verification = await recheckOperation(c, start, work);
  assert.equal(f.lookups, 2);
  await blocked(t, recheckOperation(c, start, { ...work, builder: 'verifier' }), /independent/);
  await blocked(t, recheckOperation(c, start, { ...work, review: { ...work.review, verifier: 'someone else' } }), /independent/);
  await blocked(t, recheckOperation(c, start, { ...work, review: { ...work.review, state: 'DISMISSED' } }), /authenticated/);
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

coreTest('issue 98: manual starter and supervised intake give the same decision for incoming jobs', t => {
  const f = fixture(t, 'docs/releases/st-031-operator-acceptance.md');
  const files = starterFiles(f.core, source(f).commit, 'operator/community');
  const visible = text => text.replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ');
  assert.match(visible(files['AGENTS.md']), /human owner directly accepts .*do not post, edit, label, claim, dispatch or work/);
  assert.match(visible(files['AGENTS.md']), /operator’s own `ready` brief .*start after the usual checks without another approval/i);
  for (const guide of [files['README.md'], load(f.core, 'docs/intake-guide.md')]) {
    const rows = guide.replace(/<!--[\s\S]*?-->/g, '').split('\n')
      .filter(line => line.startsWith('| '))
      .map(line => line.split('|').slice(1, 3).map(cell => cell.trim()));
    for (const [situation, action] of [
      [/ready/i, /no posts or starts/i], [/edits only/i, /wait/i], [/declined/i, /stop.*replay/i],
      [/changed scope/i, /fresh acceptance/i], [/accepted scope/i, /recheck.*permissions/i],
    ]) {
      const matches = rows.filter(([condition]) => situation.test(condition));
      assert.equal(matches.length, 1, `missing or ambiguous decision for ${situation}`);
      assert.match(matches[0][1], action);
    }
  }
  const authority = visible(files[form].split('## Authority')[1].split('## Job')[0]);
  for (const surface of [authority, visible(files['README.md'])]) {
    assert.match(surface, /receiving operator.*directly accept.*before posting or starting/i);
  }
});

coreTest('issue 98: the operator acceptance release cannot enter shared publication without migration', t => {
  const f = fixture(t, 'docs/releases/st-031-operator-acceptance.md');
  const release = source(f);
  assert.throws(() => prepare(f, release), /incompatible release needs a migration/);
});

// The setup contract keeps starter provenance separate from a publication,
// including across an interrupted installation and an owner-reviewed transition.
coreTest('board transition: a name-only outside starter resumes and replays without becoming a full installation', async t => {
  const f = fixture(t);
  const starter = source(f);
  const repo = join(f.home, 'community');
  execFileSync('git', ['init', '-q', repo]);
  const board = 'operator/community';
  const files = renderStarter(root, 'operator', 'community', starter.commit);
  assert.deepEqual(starterFiles(f.core, starter.commit, board), files);
  assert.deepEqual(Object.keys(files), ['README.md', 'AGENTS.md', form]);
  put(repo, 'README.md', files['README.md']);
  const input = { core: f.core, repo, board, source: starter.commit, base: save(repo), kind: 'quick',
    id: 41, owner: 'operator', identityVerified: true, sourceVerified: true, policyClear: true, private: true, state: 'eligible' };
  const partial = inspectSetup(input);
  assert.deepEqual(partial, { status: 'INCOMPLETE', missing: ['AGENTS.md', form] });
  for (const path of partial.missing) put(repo, path, files[path]);
  input.base = save(repo);
  const reader = client(f);
  await blocked(t, currentRules(reader), /empty channel/);
  const published = prepare(f, starter);
  f.main = published.candidate;
  assert.deepEqual(inspectSetup(input), { status: 'COMPLETE', missing: [] });
  assert.deepEqual(inspectTransition(input), { status: 'FOLLOWING', changes: {} });
  const operation = await beginOperation(reader, { phase: 'brief', job: 'Review community onboarding', head: null });
  assert.equal(operation.publication, published.candidate);
  assert.notEqual(operation.publication, starter.commit);
  assert.equal(head(repo), input.base);
  assert.equal(git(repo, 'status', '--porcelain'), '');
  put(repo, form, files[form] + 'Additional evidence required.\n');
  const edited = { ...input, base: save(repo) };
  assert.throws(() => inspectSetup(edited), /owner review/);
  assert.deepEqual(inspectTransition(edited), { status: 'FOLLOWING', changes: {} });
  put(repo, 'AGENTS.md', files['AGENTS.md'].replace('## Shared Core checks (v1)', '## Local checks'));
  assert.throws(() => inspectTransition({ ...input, base: save(repo) }), /conflicting shared/);
  t.diagnostic(json({ partial, board, starter: starter.commit, publication: operation.publication, replay: inspectSetup(input) }));
});

coreTest('board transition: quick and full in-place proposals preserve local data and require exact owner consent', async t => {
  const f = fixture(t);
  const published = prepare(f, source(f)); f.main = published.candidate;
  const legacy = '3edbf8413865ecbbdde1aac516bdf2cf17caf126';
  for (const kind of ['quick', 'full']) {
    const reader = client(f);
    const board = `community/${kind}`;
    const repo = join(f.home, kind);
    const localHold = 'Local rule: require a second verifier.\n';
    const note = 'Use the local escalation list.\n';
    const expected = {};
    if (kind === 'quick') {
      execFileSync('git', ['init', '-q', repo]);
      const originals = renderStarter(root, 'community', kind, legacy, legacy);
      // ST-030 changed only the shared references. Keep the original pin and
      // board wording rather than importing later starter policy during transition.
      const transitioned = renderStarter(root, 'community', kind, legacy, 'bbf40fdd7561a8fbeda20df6f9a2cd13e2f6bd2a');
      put(repo, 'README.md', originals['README.md'] + note);
      put(repo, 'AGENTS.md', originals['AGENTS.md'] + localHold);
      put(repo, form, originals[form] + 'Include the impact on volunteers.\n');
      expected['README.md'] = transitioned['README.md'] + note;
      expected['AGENTS.md'] = transitioned['AGENTS.md'] + localHold;
    } else {
      execFileSync('git', ['clone', '-q', '--no-checkout', root, repo]);
      git(repo, 'checkout', '-q', '--detach', legacy);
      put(repo, 'AGENTS.md', localHold);
      put(repo, form, load(repo, 'templates/board/workboard-brief.md'));
      expected['AGENTS.md'] = load(root, 'templates/shared-reads.md') + '\n' + localHold;
    }
    const policy = { ...JSON.parse(load(root, 'templates/workboard-update-policy.json')), board };
    put(repo, '.workboard-update/policy.json', json(policy));
    put(repo, 'adopter/holds.md', 'Do not deploy.\n');
    const base = save(repo);
    const input = { core: root, repo, board, branch: 'main', source: legacy, base, kind, owner: 'operator', id: 42,
      private: true, identityVerified: true, sourceVerified: true, policyClear: true, state: 'eligible' };
    for (const state of ['paused', 'declined']) {
      assert.deepEqual(inspectTransition({ ...input, state }), { status: 'HELD', reason: state, changes: {} });
    }
    assert.throws(() => inspectTransition({ ...input, identityVerified: false }), /unverified/);
    const plan = inspectTransition(input);
    assert.equal(plan.status, 'UNCONVERTED');
    assert.deepEqual(plan.changes, expected);
    assert.ok(plan.changes['AGENTS.md'].includes(load(root, 'templates/shared-reads.md')));
    assert.doesNotMatch(plan.changes['AGENTS.md'], /Workboard Core at commit/);
    for (const [path, body] of Object.entries(expected)) put(repo, path, body);
    const revision = save(repo);
    const release = published.entry.commit;
    const pr = { board, id: input.id, base, head: revision, release, publication: published.candidate, open: true,
      onlyProposal: true, checksPassed: true, historyComplete: true, number: 7, records: [] };
    await blocked(t, checkTransition(input, pr, reader), /owner_acceptance_required/);
    const comment = { kind: 'comment', actor: input.owner, authenticated: true, actorType: 'User', edited: false, viaApp: false,
      text: `OWNER ACCEPT ${revision}: ACCEPT\nBoard: ${board}\nBase: ${base}\nPR: #7\nRelease: ${release}\nOwner: operator` };
    pr.records = [comment];
    pr.confirmation = { schema_version: 1, confirmed: true, board, base, head: revision, release, pr: 7,
      owner: input.owner, channel: 'direct conversation' };
    await blocked(t, checkTransition(input, pr, reader), /confirm human/);
    pr.humanConfirmed = true;
    await blocked(t, checkTransition(input, { ...pr, base: revision }, reader), /stale base/);
    await blocked(t, checkTransition(input, { ...pr, records: [{ ...comment, actor: 'builder' }] }, reader), /forged/);
    const checked = await checkTransition(input, pr, reader);
    assert.equal(checked.status, 'CHECKED_ONLY');
    const merged = { ...pr, commit: revision, private: true, confirmed: true };
    assert.throws(() => verifyTransition(input, checked, { ...merged, confirmed: false }), /unconfirmed/);
    assert.deepEqual(verifyTransition(input, checked, merged), { status: 'FOLLOWING', changes: {} });
    assert.equal(git(repo, 'show', `${revision}:adopter/holds.md`), 'Do not deploy.\n');
    assert.equal(git(repo, 'show', `${revision}:${form}`), git(repo, 'show', `${base}:${form}`));
    if (kind === 'quick') {
      assert.doesNotMatch(load(repo, 'README.md'), /one fixed commit/);
      put(repo, 'AGENTS.md', expected['AGENTS.md'] + load(root, 'templates/shared-reads.md'));
      assert.throws(() => inspectTransition({ ...input, base: save(repo) }), /conflicting shared/);
      put(repo, 'AGENTS.md', expected['AGENTS.md']);
    }
    put(repo, 'adopter/holds.md', 'Changed hold.\n');
    const unsafe = save(repo);
    assert.throws(() => verifyTransition(input, checked, { ...merged, commit: unsafe }), /unexpected change/);
    put(repo, 'README.md', 'Locally edited\n');
    assert.throws(() => inspectTransition({ ...input, base: save(repo) }), /owner review: README/);
    put(repo, '.workboard-update/policy.json', json({ ...policy, mode: 'notes', opt_in: true }));
    assert.equal(inspectTransition({ ...input, branch: 'main', base: save(repo) }).status, 'HELD');
    t.diagnostic(json({ kind, checked, paths: git(repo, 'diff', '--name-only', base, revision).trim().split('\n') }));
  }
});
