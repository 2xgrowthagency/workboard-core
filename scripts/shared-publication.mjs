import { HASH, SHA, json, keys, requireThat as ensure } from './workboard-adopter.mjs';
import { INDEX, ORIGIN, canonical, digest, entryDigest, git, readIndex, trustedSnapshot,
  validateIndex, verifyPayloads, verifyPublicationHistory } from './workboard-channel.mjs';
import { validateRecord } from './check-upstream-sync.mjs';
import { CORE_CAPABILITIES, parseJsonWithoutDuplicateKeys as parse } from './check-workboard-capabilities.mjs';
import { validateQaReceipt } from './check-qa-receipt.mjs';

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

function releaseRules(entry, payload) {
  const capabilities = parse(payload.files.get('workboard-capabilities.json').toString()).capabilities;
  ensure(CORE_CAPABILITIES.every(id => capabilities[id]?.status === 'supported'), 'missing supported Core capability');
  const reader = capabilities.shared_rules;
  ensure(reader?.status === 'supported' && reader.version === '1.0.0' && reader.evidence.files.includes(SOURCE), 'missing compatible shared rules capability');
  ensure(entry.compatibility === 'backward-compatible', 'incompatible release needs a migration');
  const bytes = payload.files.get(SOURCE);
  ensure(bytes?.length <= 8192 && payload.modes.get(SOURCE) === '100644', 'missing or unsafe rule data');
  const rules = validateRules(parse(bytes.toString()));
  const hash = digest(bytes);
  const records = entry.migrations.map(path => validateRecord(payload.files.get(path).toString()));
  ensure(records.some(record => record.shared_rules_digest === hash && record.migration_impact.toLowerCase() !== 'none'),
    'migration must cover these exact rules');
  return { rules, capabilities, files: payload.files, hash };
}

function compatible(before, after) {
  for (const phase of phases) ensure(subset(before.rules[phase], after.rules[phase]), `removed ${phase} requirement`);
  ensure(!before.rules.retire_v1_on || before.rules.retire_v1_on === after.rules.retire_v1_on, 'changed retirement notice');
  for (const path of before.files.keys()) ensure(after.files.has(path), 'removed managed surface');
  for (const [id, capability] of Object.entries(before.capabilities)) {
    if (capability.status !== 'supported') continue;
    const next = after.capabilities[id];
    const [major, minor, patch] = capability.version.split('.').map(Number);
    const [a, b, c] = next?.version?.split('.').map(Number) ?? [];
    ensure(next?.status === 'supported' && [major, minor, patch, a, b, c].every(Number.isSafeInteger)
      && a === major && (b > minor || (b === minor && c >= patch)), `incompatible capability: ${id}`);
  }
}

function render(entry, release, current, withdrawals) {
  const stopped = entry.kind === 'withdrawal';
  const record = { schema_version: 1, repository: ORIGIN, channel: 'stable-v2', status: stopped ? 'WITHDRAWN' : 'CURRENT',
    sequence: entry.sequence, entry_sha256: entryDigest(entry), release_sequence: release.sequence,
    release_sha256: entryDigest(release), commit: release.commit, manifest_sha256: release.manifest_sha256,
    rules_sha256: current.hash, rules: stopped ? null : current.rules, withdrawals };
  const lines = [`# Workboard shared rules: ${record.status}`, '',
    `Stable v2 entry ${entry.sequence}: \`${record.entry_sha256}\``, '',
    `Release ${release.sequence} (${release.release}): \`${record.release_sha256}\``, '',
    `Source: [${release.commit}](${ORIGIN}/tree/${release.commit})`, '',
    `Manifest SHA-256: \`${release.manifest_sha256}\``, '', `Rules SHA-256: \`${current.hash}\``, '',
    `Check the [publication and private receipt steps](${ORIGIN}/blob/${release.commit}/docs/shared-rules.md) before relying on this snapshot.`, ''];
  if (stopped) lines.push('Stop checks and pending merges. Draft only until a reviewed correction.', '');
  else {
    lines.push('Check the information, not the wording. Keep all local holds. This page grants no authority.', '');
    for (const phase of phases) lines.push(`- **${phase}**: ${current.rules[phase].map(key => phase === 'merge' && key === 'merger' ? 'authorized named merger' : labels[key]).join('; ')}.`);
    lines.push('');
    if (current.rules.retire_v1_on) lines.push(`Before ${current.rules.retire_v1_on} UTC, review and install a trusted generation 2 reader or use the manual checks. Generation 1 stops on that date.`, '');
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
function* views(index, payloads) {
  const withdrawals = [], releases = new Map();
  let release, current;
  for (const entry of index.entries) {
    if (entry.kind === 'withdrawal') {
      withdrawals.push({ sequence: entry.sequence, target_sequence: entry.target_sequence,
        source_reference: entry.source_reference, digest: entryDigest(entry), resolved_by: null });
    } else {
      const next = releaseRules(entry, payloads.get(entry.sequence));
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
    yield render(entry, release, current, withdrawals);
  }
}

// Pure preparation returns bytes, never a publication verdict or a filesystem write.
export function preparePromotion(core, base, entry) {
  const index = readIndex(core, base);
  index.entries.push(entry);
  const payloads = verifyPayloads(core, validateIndex(index), base);
  const view = [...views(index, payloads)].at(-1);
  return { [INDEX]: json(index), ...view };
}

function firstParent(core, earlier, later) {
  ensure(sha(earlier) && sha(later) && git(core, 'rev-list', '--first-parent', later).split('\n').includes(earlier), 'not on protected first-parent history');
}

export function auditViews(core, snapshot) {
  const { index, payloads } = verifyPublicationHistory(core, snapshot);
  const changes = git(core, 'rev-list', '--first-parent', '--reverse', snapshot, '--', INDEX, PAGE, DATA).trim().split('\n');
  const initial = changes.shift();
  ensure(readIndex(core, initial).entries.length === 0 && !git(core, 'ls-tree', initial, '--', PAGE, DATA), 'invalid empty channel');
  ensure(changes.length === index.entries.length, 'each entry needs one atomic publication');
  const generated = views(index, payloads);
  let previous = initial;
  const events = index.entries.map((entry, i) => {
    const commit = changes[i];
    const parent = git(core, 'rev-parse', `${commit}^1`).trim();
    const paths = git(core, 'diff', '--no-renames', '--name-only', '-z', parent, commit).split('\0').filter(Boolean);
    ensure(same(paths.sort(), [INDEX, PAGE, DATA].sort()), 'promotion must change only the index and both current views');
    if (entry.kind === 'release') {
      firstParent(core, entry.commit, parent);
      firstParent(core, previous, entry.commit);
      ensure(entry.commit !== previous, 'separate merged source required');
    }
    const view = generated.next().value;
    const expected = { [INDEX]: json({ ...index, entries: index.entries.slice(0, i + 1) }), ...view };
    for (const [path, bytes] of Object.entries(expected)) {
      ensure(git(core, 'ls-tree', commit, '--', path).startsWith('100644 blob ')
        && git(core, 'cat-file', 'blob', `${commit}:${path}`) === bytes, `inconsistent current publication: ${path}`);
    }
    previous = commit;
    return { commit, parent, entry, data: parse(view[DATA]) };
  });
  return events;
}

const login = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,38}$/.test(value) && !['none', 'unknown', 'tbd'].includes(value);
export function checkReview(review, author, head) {
  ensure(login(author) && login(review?.actor) && review.authenticated === true && review.state === 'APPROVED'
    && review.head === head && review.actor !== author, 'independent authenticated approval required');
  const qa = validateQaReceipt({ text: review.text, author, expectedHead: head, expectedVerdict: 'PASS' });
  ensure(qa.valid && qa.receipt.verifier === review.actor, 'exact-head QA must match the reviewer');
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
  checkReview(proof.review, proof.author, proof.head);
  ensure(login(proof.merger) && proof.merger !== proof.author && proof.merger === proof.authorized_merger, 'unauthorized merger');
  ensure(Array.isArray(proof.required) && proof.required.length > 0 && Array.isArray(proof.checks)
    && new Set(proof.checks.map(c => c.name)).size === proof.checks.length
    && proof.required.every(name => typeof name === 'string' && name.trim() && proof.checks.some(c => c.name === name))
    && proof.checks.every(c => c.trusted === true && c.head === proof.head && c.conclusion === 'success'), 'missing or stale green checks');
  if (kind !== 'source') {
    for (const board of ['quick', 'full', 'external']) {
      ensure(proof.checks.some(c => c.name === `shared-rules/${board}`), `missing ${board} rehearsal`);
    }
  }
  if (pending) return Date.now();
  ensure(typeof proof.published_at === 'string' && new Date(proof.published_at).toISOString() === proof.published_at
    && Date.parse(proof.published_at) <= Date.now(), 'unverified publication date');
  return Date.parse(proof.published_at);
}

async function verifiedEvents(core, snapshot, host, candidate) {
  const events = auditViews(core, candidate ?? snapshot);
  const latest = events.at(-1);
  ensure(latest, 'empty channel: drafting only');
  if (candidate) ensure(latest.commit === candidate && latest.parent === snapshot, 'stale or mixed promotion base');
  let retirement, lastPublication = 0;
  for (const { commit, entry, data } of events) {
    const sourceTime = entry.kind === 'release' ? await protectedChange(core, host, entry.commit, 'source', false) : lastPublication;
    const kind = data.rules?.resolves.length ? 'recovery' : entry.kind;
    const published = await protectedChange(core, host, commit, kind, candidate === commit);
    ensure(published >= sourceTime && sourceTime >= lastPublication, 'publication time reversed');
    lastPublication = published;
    if (!retirement && data.rules?.retire_v1_on) {
      retirement = Date.parse(data.rules.retire_v1_on);
      ensure(retirement - published >= 30 * 86400000, 'give readers at least 30 days notice');
    }
  }
  ensure(await trustedSnapshot(core) === snapshot, 'public reference changed during check; restart');
  return latest;
}

export async function checkPromotion({ core, candidate, host }) {
  ensure(sha(candidate), 'exact candidate head required');
  const base = await trustedSnapshot(core);
  const event = await verifiedEvents(core, base, host, candidate);
  return { base, candidate, status: 'CHECKED_ONLY', entry_sha256: event.data.entry_sha256, activation_authorized: false };
}

export async function currentRules({ core, host, previous, generation }) {
  const snapshot = await trustedSnapshot(core);
  if (previous !== null) firstParent(core, previous, snapshot);
  const { commit, data } = await verifiedEvents(core, snapshot, host);
  // Preserve a high-water mark even for a withdrawal or an expired client.
  ensure(await host.remember(previous, snapshot) === true, 'private checkpoint changed or not saved');
  ensure(data.status === 'CURRENT', `withdrawn release: ${data.withdrawals.at(-1)?.target_sequence}; draft only`);
  const retired = data.rules.retire_v1_on && Date.now() >= Date.parse(data.rules.retire_v1_on);
  ensure(generation === 2 || (generation === 1 && !retired), 'unsupported or retired reader');
  return { snapshot, publication: commit, data };
}
