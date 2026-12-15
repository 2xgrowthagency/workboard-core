#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadRelease, planUpgrade, LEGACY_COMPAT_PATHS } from './workboard-adopter.mjs';
import { validateRecord } from './check-upstream-sync.mjs';
import { parseJsonWithoutDuplicateKeys as parseJSON, validateCapabilityManifest } from './check-workboard-capabilities.mjs';

export const ORIGIN = 'https://github.com/2xgrowthagency/workboard-core';
export const INDEX = 'channels/stable-v2.json';
const SHA = /^[a-f0-9]{40}$/;
const HASH = /^[a-f0-9]{64}$/;
const COMMON = ['schema_version', 'kind', 'sequence', 'previous_entry_sha256'];
const RELEASE = ['commit', 'manifest_sha256', 'release', 'protocol_version', 'compatibility', 'source_reference', 'migrations'];
export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  return JSON.stringify(value);
}
export const entryDigest = entry => digest(canonical(entry));
function ensure(ok, reason) { if (!ok) throw new Error(reason); }
function keys(value, names, label) {
  ensure(value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).sort().join('|') === [...names].sort().join('|'), `${label}: missing or unknown fields`);
}
export function git(core, ...args) {
  const r = spawnSync('git', ['--no-replace-objects', '-C', core, ...args], {
    encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
  });
  ensure(r.status === 0, `unverifiable git input: ${args[0]}`);
  return r.stdout;
}
function commit(core, ref) {
  ensure(typeof ref === 'string' && SHA.test(ref), 'expected exact lowercase 40-character commit');
  ensure(git(core, 'rev-parse', '--verify', `${ref}^{commit}`).trim() === ref, 'unresolved commit');
  return ref;
}
function ancestor(core, before, after) {
  const mergeBase = git(core, 'merge-base', before, after).trim();
  ensure(mergeBase === before, 'unreachable, divergent or downgraded history');
}
function publicReference(value) {
  ensure(typeof value === 'string' && /^https:\/\/github\.com\/2xgrowthagency\/workboard-core\/(issues\/\d+|releases\/tag\/[\w.-]+)$/.test(value), 'source must be a public canonical Core issue or release');
}
function blob(core, ref, path) {
  const tree = git(core, 'ls-tree', ref, '--', path).trim();
  ensure(/^100(644|755) blob [a-f0-9]{40}\t/.test(tree), `missing or unsafe historical file: ${path}`);
  return git(core, 'show', `${ref}:${path}`);
}
export function readIndex(core, ref) {
  return parseJSON(blob(core, commit(core, ref), INDEX));
}
export function validateIndex(index) {
  keys(index, ['schema_version', 'repository', 'channel', 'entries'], 'index');
  ensure(index.schema_version === 1 && index.repository === ORIGIN && index.channel === 'stable-v2', 'unsupported channel or trusted origin');
  ensure(Array.isArray(index.entries), 'entries must be an array');
  let previous = null;
  const withdrawals = new Set();
  for (const [i, entry] of index.entries.entries()) {
    keys(entry, [...COMMON, ...(entry?.kind === 'release' ? RELEASE : ['target_sequence', 'reason', 'source_reference'])], 'entry');
    ensure(entry.schema_version === 1 && ['release', 'withdrawal'].includes(entry.kind), 'unsupported entry format');
    ensure(entry.sequence === i + 1 && entry.previous_entry_sha256 === previous, 'sequence gap or previous digest mismatch');
    publicReference(entry.source_reference);
    if (entry.kind === 'release') {
      ensure(typeof entry.commit === 'string' && SHA.test(entry.commit) && typeof entry.manifest_sha256 === 'string' && HASH.test(entry.manifest_sha256), 'invalid release coordinates');
      ensure(typeof entry.release === 'string' && /^ST-\d{3}$/.test(entry.release) && typeof entry.protocol_version === 'string'
        && /^2\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(entry.protocol_version)
        && entry.protocol_version.split('.').every(p => Number.isSafeInteger(Number(p))), 'stable-v2 requires protocol 2.x');
      ensure(['backward-compatible', 'behavior-change', 'breaking'].includes(entry.compatibility), 'unsupported compatibility');
      ensure(Array.isArray(entry.migrations) && entry.migrations.length > 0 && new Set(entry.migrations).size === entry.migrations.length
        && entry.migrations.every(p => typeof p === 'string' && /^docs\/releases\/[a-z0-9-]+\.md$/.test(p)), 'invalid migration records');
    } else {
      ensure(Number.isSafeInteger(entry.target_sequence) && entry.target_sequence > 0 && entry.target_sequence < entry.sequence
        && index.entries[entry.target_sequence - 1]?.kind === 'release' && !withdrawals.has(entry.target_sequence), 'invalid or repeated withdrawal');
      ensure(typeof entry.reason === 'string' && entry.reason.trim().length > 0, 'withdrawal needs a reason');
      withdrawals.add(entry.target_sequence);
    }
    previous = entryDigest(entry);
  }
  return index;
}
export function appendOnly(before, after) {
  validateIndex(before); validateIndex(after);
  ensure(after.entries.length >= before.entries.length
    && before.entries.every((entry, i) => canonical(entry) === canonical(after.entries[i])), 'channel history rewritten');
}
function versionCompare(a, b) {
  const aa = a.split('.').map(Number); const bb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (aa[i] !== bb[i]) return aa[i] > bb[i] ? 1 : -1;
  return 0;
}
export function verifyPayloads(core, index, mergedHead, { fullFromSequence = 1 } = {}) {
  validateIndex(index); commit(core, mergedHead);
  const payloads = new Map();
  let previous;
  for (const entry of index.entries) {
    if (entry.kind !== 'release') continue;
    commit(core, entry.commit); ancestor(core, entry.commit, mergedHead);
    if (previous) {
      ensure(previous.commit !== entry.commit, 'duplicate release commit');
      ancestor(core, previous.commit, entry.commit);
      ensure(versionCompare(entry.protocol_version, previous.protocol_version) >= 0, 'protocol downgrade');
    }
    const manifestBytes = blob(core, entry.commit, 'workboard-adopter-release.json');
    const manifest = parseJSON(manifestBytes);
    keys(manifest, ['schema_version', 'release', 'protocol_version', 'source_reference', 'compatibility', 'migrations', 'adopter_owned', 'files'], 'published manifest');
    ensure(manifest.schema_version === 1, 'unsupported published manifest schema');
    for (const field of ['release', 'protocol_version', 'compatibility', 'source_reference', 'migrations']) {
      ensure(canonical(entry[field]) === canonical(manifest[field]), `manifest coordinates disagree: ${field}`);
    }
    ensure(entry.manifest_sha256 === digest(manifestBytes), 'manifest digest mismatch');
    previous = entry;
    // Earlier published payloads keep their original assurance; newer rules must not
    // retroactively require new surfaces or capabilities before the accepted pin.
    if (entry.sequence < fullFromSequence) continue;
    const release = loadRelease(core, entry.commit);
    for (const path of entry.migrations) {
      const record = validateRecord(release.files.get(path).toString());
      ensure(record.upgrade_id === entry.release && record.source_reference === entry.source_reference
        && record.compatibility === entry.compatibility, 'migration record coordinates disagree');
    }
    const capabilities = validateCapabilityManifest({ files: release.files, manifest: parseJSON(release.files.get('workboard-capabilities.json').toString()) });
    ensure(capabilities.valid, `invalid capabilities: ${capabilities.errors.join('; ')}`);
    payloads.set(entry.sequence, release);
  }
  return payloads;
}
// Each addition must name a payload already reachable before that publication,
// not merely a commit made reachable by a later merge.
export function verifyPublicationHistory(core, snapshot, { fullFromSequence = 1 } = {}) {
  commit(core, snapshot);
  ensure(git(core, 'rev-parse', '--is-shallow-repository').trim() === 'false', 'complete history required');
  ensure(git(core, 'replace', '-l').trim() === '', 'replacement objects are ambiguous history');
  ensure(!existsSync(git(core, 'rev-parse', '--path-format=absolute', '--git-path', 'info/grafts').trim()), 'grafted history is ambiguous');
  let previous = { schema_version: 1, repository: ORIGIN, channel: 'stable-v2', entries: [] };
  const changes = git(core, 'rev-list', '--first-parent', '--reverse', snapshot, '--', INDEX).trim().split('\n').filter(Boolean);
  ensure(changes.length > 0, 'channel not initialized');
  for (const ref of changes) {
    const current = readIndex(core, ref); appendOnly(previous, current);
    const parent = git(core, 'rev-parse', `${ref}^1`).trim();
    for (const entry of current.entries.slice(previous.entries.length)) {
      if (entry.kind === 'release') ancestor(core, commit(core, entry.commit), parent);
    }
    previous = current;
  }
  ensure(canonical(previous) === canonical(readIndex(core, snapshot)), 'ambiguous index history');
  return { index: previous, payloads: verifyPayloads(core, previous, snapshot, { fullFromSequence }) };
}
export function validatePublication({ core, base, candidate }) {
  commit(core, base); commit(core, candidate); ancestor(core, base, candidate);
  const initialized = git(core, 'ls-tree', base, '--', INDEX).trim();
  const before = initialized ? readIndex(core, base) : { schema_version: 1, repository: ORIGIN, channel: 'stable-v2', entries: [] };
  const after = readIndex(core, candidate);
  appendOnly(before, after);
  const fullFromSequence = before.entries.length + 1;
  const payloads = verifyPayloads(core, after, base, { fullFromSequence });
  verifyPublicationHistory(core, candidate, { fullFromSequence });
  return { schema_version: 1, channel_status: 'VALID_PUBLICATION', base, candidate, entries: after.entries.length, verified_releases: payloads.size, activation_authorized: false };
}
export function makePin(entry, publication) {
  return { schema_version: 1, repository: ORIGIN, channel: 'stable-v2', sequence: entry.sequence,
    entry_sha256: entryDigest(entry), commit: entry.commit, manifest_sha256: entry.manifest_sha256, publication_commit: publication };
}
function validatePin(core, pin, index, snapshot) {
  keys(pin, ['schema_version', 'repository', 'channel', 'sequence', 'entry_sha256', 'commit', 'manifest_sha256', 'publication_commit'], 'accepted pin');
  ensure(pin.schema_version === 1 && pin.repository === ORIGIN && pin.channel === 'stable-v2' && Number.isSafeInteger(pin.sequence), 'invalid accepted pin');
  const accepted = index.entries[pin.sequence - 1];
  ensure(accepted?.kind === 'release' && canonical(makePin(accepted, pin.publication_commit)) === canonical(pin), 'accepted entry changed or missing');
  commit(core, pin.publication_commit); ancestor(core, pin.publication_commit, snapshot);
  const oldIndex = readIndex(core, pin.publication_commit); appendOnly(oldIndex, index);
  ensure(canonical(oldIndex.entries[pin.sequence - 1]) === canonical(accepted), 'pin was not published at accepted snapshot');
  return accepted;
}
export function readChannel({ core, snapshot, repo, pin, attestation }) {
  const index = validateIndex(readIndex(core, snapshot));
  const accepted = pin ? validatePin(core, pin, index, snapshot) : undefined;
  const { payloads } = verifyPublicationHistory(core, snapshot, { fullFromSequence: accepted?.sequence ?? Infinity });
  const result = { schema_version: 1, repository: ORIGIN, channel: 'stable-v2', publication_commit: snapshot,
    channel_status: 'NO_UPDATE', entries: index.entries, blockers: [], patch: '', activation_authorized: false };
  if (!pin) return { ...result, channel_status: index.entries.length ? 'ENROLLMENT_REQUIRED' : 'NO_UPDATE',
    explanation: 'A reviewed baseline pin is required before adoption. No enrollment or activation is performed.' };
  const latest = index.entries.filter(e => e.kind === 'release').at(-1);
  const affected = index.entries.filter(e => e.kind === 'withdrawal' && e.target_sequence >= accepted.sequence);
  const pending = index.entries.filter(e => e.kind === 'release' && e.sequence > accepted.sequence);
  const blockers = affected.map(e => `withdrawn_release:${e.target_sequence}:${e.reason}`);
  let previous = payloads.get(accepted.sequence);
  for (const entry of pending) {
    if (entry.compatibility !== 'backward-compatible') blockers.push(`migration_required:${entry.sequence}:${entry.compatibility}`);
    const next = payloads.get(entry.sequence);
    for (const path of previous.files.keys()) if (!next.files.has(path)) blockers.push(`removed_surface_requires_migration:${entry.sequence}:${path}`);
    previous = next;
  }
  ensure(repo, 'adopter repository required with accepted pin');
  ensure(git(repo, 'status', '--porcelain=v1', '--untracked-files=all').trim() === '', 'adopter must be clean');
  const baseline = payloads.get(accepted.sequence);
  const baselinePlan = planUpgrade({ repo, release: baseline, previous: baseline, attestation: undefined });
  if (baselinePlan.status === 'BLOCKED' || baselinePlan.changes.length) blockers.push('accepted_baseline_drift', ...baselinePlan.blockers);
  const proposal = planUpgrade({ repo, release: payloads.get(latest.sequence), previous: baseline, attestation });
  blockers.push(...proposal.blockers);
  if (blockers.length) return { ...result, channel_status: 'BLOCKED', blockers: [...new Set(blockers)], readiness_status: proposal.status, proposed_pin: null };
  return { ...result, channel_status: pending.length ? 'UPDATE_AVAILABLE' : 'NO_UPDATE', readiness_status: proposal.status,
    readiness: { ...proposal, patch: undefined }, patch: proposal.patch,
    proposed_pin: makePin(latest, snapshot), checked_sequences: pending.map(e => e.sequence) };
}
export async function trustedSnapshot(core) {
  const origin = git(core, 'remote', 'get-url', 'origin').trim().replace(/\.git$/, '');
  ensure([ORIGIN, 'git@github.com:2xgrowthagency/workboard-core', 'ssh://git@github.com/2xgrowthagency/workboard-core'].includes(origin), 'canonical origin required');
  const response = await fetch('https://api.github.com/repos/2xgrowthagency/workboard-core/git/ref/heads/main', {
    redirect: 'error', signal: AbortSignal.timeout(15000), headers: { Accept: 'application/vnd.github+json' },
  });
  ensure(response.ok, 'trusted default branch could not be resolved');
  const ref = await response.json();
  ensure(ref.ref === 'refs/heads/main' && ref.object?.type === 'commit', 'ambiguous default branch');
  return commit(core, ref.object.sha);
}
function readJSON(path) {
  const stat = lstatSync(path);
  ensure(stat.isFile() && !stat.isSymbolicLink(), 'input must be a regular file');
  return parseJSON(readFileSync(path, 'utf8'));
}
export async function main(argv) {
  try {
    const [command, ...rest] = argv; const opts = {};
    ensure(['read', 'publication', 'migration'].includes(command), 'expected read, publication or migration');
    const allowed = command === 'read' ? ['--core', '--repo', '--pin', '--readiness']
      : command === 'publication' ? ['--core', '--candidate'] : ['--core', '--previous-core-ref', '--core-ref'];
    for (let i = 0; i < rest.length; i += 2) {
      ensure(allowed.includes(rest[i]) && rest[i + 1] && !rest[i + 1].startsWith('--') && !Object.hasOwn(opts, rest[i]), 'unknown, duplicate or missing option');
      opts[rest[i]] = rest[i + 1];
    }
    ensure(opts['--core'], 'missing --core');
    let report;
    if (command === 'migration') report = migrationReport(opts['--core'], opts['--previous-core-ref'], opts['--core-ref']);
    else {
      const snapshot = await trustedSnapshot(opts['--core']);
      report = command === 'publication' ? validatePublication({ core: opts['--core'], base: snapshot, candidate: opts['--candidate'] })
        : readChannel({ core: opts['--core'], snapshot, repo: opts['--repo'], pin: opts['--pin'] ? readJSON(opts['--pin']) : undefined,
          attestation: opts['--readiness'] ? readJSON(opts['--readiness']) : undefined });
    }
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return report.channel_status === 'BLOCKED' ? 2 : 0;
  } catch (error) {
    process.stderr.write(`${JSON.stringify({ schema_version: 1, channel_status: 'BLOCKED', error: error.message, patch: '', activation_authorized: false }, null, 2)}\n`);
    return 2;
  }
}

// Historical inspection is deliberately separate from the strict v2 parser.
// It reports custody changes; its output is never accepted as a release or patch.
export function migrationReport(core, previous, target) {
  commit(core, previous); commit(core, target); ancestor(core, previous, target);
  ensure(git(core, 'replace', '-l').trim() === '', 'replacement objects are ambiguous history');
  ensure(!existsSync(git(core, 'rev-parse', '--path-format=absolute', '--git-path', 'info/grafts').trim()), 'grafted history is ambiguous');
  const legacy = parseJSON(blob(core, previous, 'workboard-adopter-release.json'));
  keys(legacy, ['schema_version', 'release', 'protocol_version', 'source_reference', 'compatibility', 'migrations', 'adopter_owned', 'files'], 'historical manifest');
  const oldOwned = ['projects.yaml', 'AGENTS.md', '.env*', '.local/', 'tasks/', 'adopter/', 'scheduler state', 'credentials', 'identity', 'worker history'];
  ensure(legacy.schema_version === 1 && legacy.release === 'ST-024' && legacy.protocol_version === '1.5.0'
    && canonical(legacy.adopter_owned) === canonical(oldOwned), 'unsupported historical migration format');
  publicReference(legacy.source_reference);
  ensure(legacy.compatibility === 'backward-compatible' && Array.isArray(legacy.migrations)
    && canonical(legacy.migrations) === canonical(['docs/releases/st-024-adopter-fleet-readiness.md']), 'invalid historical coordinates');
  ensure(Array.isArray(legacy.files) && legacy.files.length > 0, 'missing historical inventory');
  let last = '';
  for (const file of legacy.files) {
    keys(file, ['path', 'sha256', 'mode', 'delivery'], 'historical file');
    ensure(typeof file.path === 'string' && /^[a-zA-Z0-9_./-]+$/.test(file.path)
      && file.path.split('/').every(p => p && p !== '.' && p !== '..') && file.path > last, 'unsafe historical inventory');
    ensure(HASH.test(file.sha256) && ['100644', '100755'].includes(file.mode) && file.delivery === (file.path.startsWith('skills/') ? 'workshop' : 'patch'), 'invalid historical file');
    ensure(git(core, 'ls-tree', previous, '--', file.path).startsWith(`${file.mode} blob `)
      && digest(blob(core, previous, file.path)) === file.sha256, `historical inventory drift: ${file.path}`);
    last = file.path;
  }
  const capability = parseJSON(blob(core, previous, 'workboard-capabilities.json'));
  ensure(capability.protocol_version === legacy.protocol_version && capability.starter_sync.release === legacy.release
    && capability.starter_sync.source_reference === legacy.source_reference
    && legacy.migrations.includes(capability.starter_sync.adoption_record), 'historical coordinates disagree');
  const release = loadRelease(core, target);
  const check = validateCapabilityManifest({ files: release.files, manifest: parseJSON(release.files.get('workboard-capabilities.json').toString()) });
  ensure(check.valid, `invalid target capabilities: ${check.errors.join('; ')}`);
  const removed = legacy.files.filter(f => !release.files.has(f.path) && !LEGACY_COMPAT_PATHS.has(f.path)).map(f => f.path);
  return { schema_version: 1, channel_status: 'MIGRATION_REQUIRED', previous_core_commit: previous, target_core_commit: target,
    historical_release: legacy.release, target_release: release.manifest.release,
    ownership: { previous: oldOwned, target: release.manifest.adopter_owned,
      added: release.manifest.adopter_owned.filter(p => !oldOwned.includes(p)), removed: oldOwned.filter(p => !release.manifest.adopter_owned.includes(p)) },
    retired_surfaces: removed,
    preserved_legacy_shims: [...LEGACY_COMPAT_PATHS],
    steps: [
      'Keep dispatch disabled under operator control; preserve private tasks/ history, bindings, credentials and instructions. This report authorizes no deletion.',
      'Review the ownership differences and every retired surface in a separate migration pull request; archive private history privately, never in Core.',
      'Replace retired lane queues and Linear coordination with GitHub-issue briefs, six roles, exact-head non-author QA and explicit merger authority.',
      'Establish a clean v2 portable baseline with verified bytes and modes; keep AGENTS.md and STRATEGY.md operator-owned and the three compatibility shims outside the inventory.',
      'Run conformance, board tests, a no-write smoke brief and reviewed rollback; enroll only against a separately promoted, reviewed v2 pin. Readiness and activation remain independent.',
    ], patch: '', activation_authorized: false };
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
