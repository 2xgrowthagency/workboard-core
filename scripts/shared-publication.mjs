import childProcess from 'node:child_process';
import { devNull } from 'node:os';
import { parse as parsePath, resolve } from 'node:path';
import { HASH, SHA, json, keys, requireThat as ensure } from './workboard-adopter.mjs';
import { INDEX, ORIGIN, canonical, digest, entryDigest, git, readIndex, requireCanonicalOrigin,
  validateIndex, verifyPayloads, verifyPublicationHistory } from './workboard-channel.mjs';
import { validateRecord } from './check-upstream-sync.mjs';
import { CORE_CAPABILITIES, parseJsonWithoutDuplicateKeys as parse } from './check-workboard-capabilities.mjs';
import { validateQaReceipt } from './check-qa-receipt.mjs';

const READER_GENERATION = 1;
export const SOURCE = 'templates/shared-rules.json';
export const PAGE = 'channels/current.md';
export const DATA = 'channels/current.json';
const floor = {
  brief: ['id', 'source', 'kind', 'target', 'merger', 'authority', 'job', 'limits', 'receipt'],
  handoff: ['id', 'target', 'result', 'checks', 'blockers'],
  verification: ['id', 'target', 'result', 'checks', 'review'],
  merge: ['id', 'target', 'merger', 'checks', 'review'],
};
const labels = {
  id: 'brief identifier', source: 'request source', kind: 'kind of work', target: 'exact target and base',
  merger: 'named merger or explicit no-merge limit', authority: 'who authorized what', job: 'bounded job',
  limits: 'limits and holds', receipt: 'expected receipt', result: 'result and evidence link',
  checks: 'checks and outcomes', blockers: 'remaining blockers or none', review: 'independent exact-head QA',
  impact: 'impact on users', rollback: 'rollback steps',
};
const phases = Object.keys(floor);
const sha = value => typeof value === 'string' && SHA.test(value);
const same = (a, b) => canonical(a) === canonical(b);
const subset = (before, after) => before.every(id => after.includes(id));

export function validateRules(rules) {
  keys(rules, ['schema_version', ...phases, 'retire_v1_on', 'resolves'], 'shared rules');
  ensure(rules.schema_version === 1, 'unsupported rule schema');
  for (const phase of phases) {
    const list = rules[phase];
    ensure(Array.isArray(list) && new Set(list).size === list.length && subset(floor[phase], list)
      && subset(list, [...floor[phase], 'impact', 'rollback']), `unsupported or missing ${phase} rule`);
  }
  const end = rules.retire_v1_on;
  ensure(end === null || (typeof end === 'string' && /^\d{4}-\d\d-\d\d$/.test(end)
    && new Date(end).toISOString().slice(0, 10) === end), 'invalid reader end date');
  ensure(Array.isArray(rules.resolves) && rules.resolves.every(d => typeof d === 'string' && HASH.test(d)), 'invalid resolution');
  return rules;
}

// The channel already verified this historical manifest's coordinates and digest.
// Only read the shared contract, not today's inventory and capability requirements.
function historicalFiles(core, entry) {
  const manifest = parse(git(core, 'cat-file', 'blob', `${entry.commit}:workboard-adopter-release.json`));
  const files = new Map();
  for (const path of [SOURCE, 'workboard-capabilities.json', ...entry.migrations]) {
    const matches = manifest.files.filter(file => file.path === path);
    const bytes = git(core, 'cat-file', 'blob', `${entry.commit}:${path}`);
    ensure(matches.length === 1 && matches[0].mode === '100644' && matches[0].sha256 === digest(bytes)
      && git(core, 'ls-tree', entry.commit, '--', path).startsWith('100644 blob '), `invalid historical contract: ${path}`);
    files.set(path, Buffer.from(bytes));
  }
  return files;
}

function releaseRules(core, entry, payload) {
  const files = payload?.files ?? historicalFiles(core, entry);
  const capabilities = parse(files.get('workboard-capabilities.json').toString()).capabilities;
  if (payload) {
    ensure(CORE_CAPABILITIES.every(id => capabilities[id]?.status === 'supported'), 'missing supported Core capability');
    ensure([SOURCE, 'workboard-capabilities.json', ...entry.migrations].every(path => payload.modes.get(path) === '100644'), 'unsafe rule data');
  }
  const reader = capabilities.shared_rules;
  ensure(reader?.status === 'supported' && /^1\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(reader.version)
    && reader.evidence.files.includes(SOURCE), 'missing compatible shared rules capability');
  ensure(entry.compatibility === 'backward-compatible', 'incompatible release needs a migration');
  const bytes = files.get(SOURCE);
  ensure(bytes?.length <= 8192, 'missing or unsafe rule data');
  const rules = validateRules(parse(bytes.toString()));
  const hash = digest(bytes);
  const records = entry.migrations.map(path => validateRecord(files.get(path).toString()));
  ensure(records.some(record => record.shared_rules_digest === hash && record.migration_impact.toLowerCase() !== 'none'),
    'migration must cover these exact rules');
  return { rules, capabilities, hash };
}

function compatible(before, after) {
  for (const phase of phases) ensure(subset(before.rules[phase], after.rules[phase]), `removed ${phase} requirement`);
  ensure(!before.rules.retire_v1_on || before.rules.retire_v1_on === after.rules.retire_v1_on, 'changed retirement notice');
  for (const [id, capability] of Object.entries(before.capabilities)) {
    if (capability.status !== 'supported') continue;
    const next = after.capabilities[id];
    const [major, minor, patch] = capability.version.split('.').map(Number);
    const [a, b, c] = next?.version?.split('.').map(Number) ?? [];
    ensure(next?.status === 'supported' && [major, minor, patch, a, b, c].every(Number.isSafeInteger)
      && a === major && (b > minor || (b === minor && c >= patch)), `incompatible capability: ${id}`);
  }
}

function recordFor(entry, release, current, withdrawals) {
  const stopped = entry.kind === 'withdrawal';
  return { schema_version: 1, repository: ORIGIN, channel: 'stable-v2', status: stopped ? 'WITHDRAWN' : 'CURRENT',
    sequence: entry.sequence, entry_sha256: entryDigest(entry), release_sequence: release.sequence,
    release_sha256: entryDigest(release), commit: release.commit, manifest_sha256: release.manifest_sha256,
    rules_sha256: current.hash, rules: stopped ? null : current.rules, withdrawals };
}

function render(record, release) {
  const { sequence, rules, withdrawals } = record;
  const lines = [`# Workboard shared rules: ${record.status}`, '',
    `Stable v2 entry ${sequence}: \`${record.entry_sha256}\``, '',
    `Release ${release.sequence} (${release.release}): \`${record.release_sha256}\``, '',
    `Source: [${release.commit}](${ORIGIN}/tree/${release.commit})`, '',
    `Manifest SHA-256: \`${release.manifest_sha256}\``, '', `Rules SHA-256: \`${record.rules_sha256}\``, '',
    `Check the [publication and private receipt steps](${ORIGIN}/blob/${release.commit}/docs/shared-rules.md) before relying on this snapshot.`, ''];
  if (!rules) lines.push('Stop checks and pending merges. Draft only until a reviewed correction.', '');
  else {
    lines.push('Check the information, not the wording. Keep all local holds. This page grants no authority.', '');
    for (const phase of phases) lines.push(`- **${phase}**: ${rules[phase].map(key => phase === 'merge' && key === 'merger' ? 'authorized named merger' : labels[key]).join('; ')}.`);
    lines.push('');
    if (rules.retire_v1_on) lines.push(`Before ${rules.retire_v1_on} UTC, review and install a trusted generation 2 reader or use the manual checks. Generation 1 stops on that date.`, '');
  }
  if (withdrawals.length) {
    lines.push('## Affected work', '', 'Find affected private receipts and recheck against the corrected rules. Do not roll back files automatically.', '');
    for (const item of withdrawals) lines.push(`- Release ${item.target_sequence}: [withdrawal ${item.sequence}](${item.source_reference}); ${item.resolved_by ? `corrected by release ${item.resolved_by}` : 'unresolved'}.`);
  }
  const page = `${lines.join('\n').trimEnd()}\n`;
  return { [PAGE]: page, [DATA]: json({ ...record, page_sha256: digest(page) }) };
}

// Walk even the entries a new board never used. A later label cannot erase a
// removal or turn a release following a withdrawal into an implicit repair.
function* views(core, index, payloads) {
  const withdrawals = [], releases = new Map();
  let release, current;
  for (const entry of index.entries) {
    if (entry.kind === 'withdrawal') {
      withdrawals.push({ sequence: entry.sequence, target_sequence: entry.target_sequence,
        source_reference: entry.source_reference, digest: entryDigest(entry), resolved_by: null });
    } else {
      const next = releaseRules(core, entry, payloads.get(entry.sequence));
      const pending = withdrawals.filter(w => !w.resolved_by);
      ensure(same(next.rules.resolves, pending.map(w => w.digest)), 'correction must explicitly resolve every pending withdrawal');
      if (current) compatible(current, next);
      for (const item of pending) {
        compatible(releases.get(item.target_sequence), next);
        const safe = [...releases.keys()].reverse().find(n => n < item.target_sequence && !withdrawals.some(w => w.target_sequence === n));
        if (safe) compatible(releases.get(safe), next);
        item.resolved_by = entry.sequence;
      }
      releases.set(entry.sequence, next);
      current = next; release = entry;
    }
    yield { record: recordFor(entry, release, current, withdrawals.map(w => ({ ...w }))), release };
  }
}

// Pure preparation returns bytes, never a publication verdict or a filesystem write.
export function preparePromotion(core, base, entry) {
  const index = readIndex(core, base);
  index.entries.push(entry);
  const payloads = verifyPayloads(core, validateIndex(index), base, { fullFromSequence: entry.sequence });
  const { record, release } = [...views(core, index, payloads)].at(-1);
  return { [INDEX]: json(index), ...render(record, release) };
}

function firstParent(core, earlier, later) {
  ensure(sha(earlier) && sha(later) && git(core, 'rev-list', '--first-parent', later).split('\n').includes(earlier), 'not on protected first-parent history');
}

export function auditViews(core, snapshot, { promotion = false } = {}) {
  const fullFromSequence = promotion ? readIndex(core, snapshot).entries.length : Infinity;
  const { index, payloads } = verifyPublicationHistory(core, snapshot, { fullFromSequence });
  const changes = git(core, 'rev-list', '--first-parent', '--reverse', snapshot, '--', INDEX, PAGE, DATA).trim().split('\n');
  const initial = changes.shift();
  ensure(readIndex(core, initial).entries.length === 0 && !git(core, 'ls-tree', initial, '--', PAGE, DATA), 'invalid empty channel');
  ensure(changes.length === index.entries.length, 'each entry needs one atomic publication');
  const generated = views(core, index, payloads);
  const events = index.entries.map((entry, i) => {
    const commit = changes[i];
    const parent = git(core, 'rev-parse', `${commit}^1`).trim();
    const paths = git(core, 'diff', '--no-renames', '--name-only', '-z', parent, commit).split('\0').filter(Boolean);
    ensure(same(paths.sort(), [INDEX, PAGE, DATA].sort()), 'promotion must change only the index and both current views');
    if (entry.kind === 'release') firstParent(core, entry.commit, parent);
    const { record, release } = generated.next().value;
    if (record.rules?.resolves.length) firstParent(core, changes[i - 1], entry.commit);
    for (const path of paths) ensure(git(core, 'ls-tree', commit, '--', path).startsWith('100644 blob '), `unsafe publication: ${path}`);
    const page = git(core, 'cat-file', 'blob', `${commit}:${PAGE}`);
    const bytes = git(core, 'cat-file', 'blob', `${commit}:${DATA}`);
    const data = parse(bytes);
    ensure(same(data, { ...record, page_sha256: digest(page) }), 'inconsistent current publication');
    if (promotion && commit === snapshot) {
      const expected = render(record, release);
      ensure(page === expected[PAGE] && bytes === expected[DATA] && git(core, 'cat-file', 'blob', `${commit}:${INDEX}`) === json(index),
        'promotion must use the generated bytes');
    }
    return { commit, parent, entry, data };
  });
  return events;
}

export const login = value => typeof value === 'string' && /^[a-z0-9][a-z0-9_-]{0,38}(?:\[bot\])?$/.test(value) && !['none', 'unknown', 'tbd'].includes(value);
// A maintainer can post the receipt and merge from the same account that
// opened the PR. Compare the actual workers, not their posting accounts.
export function checkReview({ author, builder, review }, head) {
  ensure(login(author) && login(review?.actor) && review.authenticated === true && review.head === head
    && ['COMMENTED', 'APPROVED'].includes(review.state), 'authenticated exact-head review required');
  ensure(typeof builder === 'string' && builder.trim(), 'builder identity required');
  const qa = validateQaReceipt({ text: review.text, author: builder, expectedHead: head, expectedVerdict: 'PASS' });
  ensure(qa.valid && qa.receipt.verifier === review.verifier, 'independent exact-head QA must match the verified reviewer');
}

// The host is a trusted local adapter, not an attestation read from the release.
// Squash merges change the commit ID: compare the entire reviewed tree as well.
async function protectedChange(core, host, commit, kind, pending) {
  const base = git(core, 'rev-parse', `${commit}^1`).trim();
  const proof = await host.observe({ repository: ORIGIN, branch: 'main', kind, commit, base, pending });
  ensure(proof.repository === ORIGIN && proof.branch === 'main' && proof.protected === true && proof.bypass === false
    && proof.base === base && proof.kind === kind && sha(proof.head) && (pending
      ? proof.state === 'OPEN' && proof.head === commit
      : proof.state === 'MERGED' && proof.merged === commit), 'unverified protected publication');
  ensure(git(core, 'rev-parse', `${proof.head}^{tree}`) === git(core, 'rev-parse', `${commit}^{tree}`)
    && git(core, 'merge-base', base, proof.head).trim() === base, 'reviewed tree or base changed');
  checkReview(proof, proof.head);
  ensure(login(proof.merger) && proof.merger === proof.authorized_merger, 'unauthorized merger');
  // CI records expire. Only a new promotion and its source need live checks.
  if (!pending && kind !== 'source') return;
  ensure(Array.isArray(proof.required) && proof.required.length > 0 && Array.isArray(proof.checks)
    && new Set(proof.checks.map(c => c.name)).size === proof.checks.length
    && proof.required.every(name => typeof name === 'string' && name.trim() && proof.checks.some(c => c.name === name))
    && proof.checks.every(c => c.trusted === true && c.head === proof.head && c.conclusion === 'success'), 'missing or stale green checks');
  if (kind === 'release' || kind === 'recovery') {
    for (const board of ['quick', 'full', 'external']) {
      ensure(proof.checks.some(c => c.name === `shared-rules/${board}`), `missing ${board} rehearsal`);
    }
  }
}

function publicSnapshot(core) {
  requireCanonicalOrigin(core);
  // Resolve anonymously outside any checkout. Local URL rewrites, proxies,
  // credential helpers and redirects must not choose a different publisher.
  const response = childProcess.execFileSync('git', ['-c', 'http.followRedirects=false', 'ls-remote', '--refs',
    '--exit-code', `${ORIGIN}.git`, 'refs/heads/main'], {
    cwd: parsePath(resolve(core)).root, encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'pipe'],
    env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, GIT_CONFIG_GLOBAL: devNull,
      GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' },
  });
  const ref = /^([a-f0-9]{40})\trefs\/heads\/main\r?\n$/.exec(response);
  ensure(ref, 'ambiguous default branch');
  return ref[1];
}

const promotionKind = event => event.data.rules?.resolves.length ? 'recovery' : event.entry.kind;

export async function checkPromotion({ core, candidate, host }) {
  ensure(sha(candidate), 'exact candidate head required');
  const base = publicSnapshot(core);
  const events = auditViews(core, candidate, { promotion: true });
  const event = events.at(-1);
  ensure(event?.commit === candidate && event.parent === base, 'stale or mixed promotion base');
  if (event.entry.kind === 'release') {
    await protectedChange(core, host, event.entry.commit, 'source', false);
    const retirement = event.data.rules.retire_v1_on;
    if (retirement && !events.slice(0, -1).some(e => e.data.rules?.retire_v1_on)) {
      ensure(Date.parse(retirement) - Date.now() >= 30 * 86400000, 'give readers at least 30 days notice');
    }
  }
  await protectedChange(core, host, candidate, promotionKind(event), true);
  ensure(publicSnapshot(core) === base, 'public reference changed during check; restart');
  return { base, candidate, status: 'CHECKED_ONLY', entry_sha256: event.data.entry_sha256, activation_authorized: false };
}

export async function currentRules({ core, host, previous }) {
  const snapshot = publicSnapshot(core);
  if (previous !== null) firstParent(core, previous, snapshot);
  const events = auditViews(core, snapshot);
  ensure(events.length, 'empty channel: drafting only');
  const { commit, data } = events.at(-1);
  const start = previous === null ? events.length - 1 : readIndex(core, previous).entries.length;
  for (const event of events.slice(start)) await protectedChange(core, host, event.commit, promotionKind(event), false);
  // Preserve a high-water mark even for a withdrawal or an expired client.
  ensure(await host.remember(previous, snapshot) === true, 'private checkpoint changed or not saved');
  ensure(data.status === 'CURRENT', `withdrawn release: ${data.withdrawals.at(-1)?.target_sequence}; draft only`);
  const retired = data.rules.retire_v1_on && Date.now() >= Date.parse(data.rules.retire_v1_on);
  ensure(!(READER_GENERATION === 1 && retired), 'unsupported or retired reader');
  return { snapshot, publication: commit, data };
}
