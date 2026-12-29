import { readFileSync } from 'node:fs';
import { boardScope, evaluateOwnerConsent, humanLogin } from './check-owner-acceptance.mjs';
import { loadRelease, SHA, requireThat as check } from './workboard-adopter.mjs';
import { parseJsonWithoutDuplicateKeys as parseJSON } from './check-workboard-capabilities.mjs';
import { PIN, POLICY, validatePolicy } from './workboard-update.mjs';
import { git } from './workboard-channel.mjs';
import { currentRules } from './shared-publication.mjs';

const template = path => readFileSync(new URL(`../templates/${path}`, import.meta.url), 'utf8');
const section = template('shared-reads.md');
const marker = '## Shared Core checks';
const intro = template('board/README.md').split('## Workboard Core pin\n\n')[1].split('\n\nWorkboard Core commit:')[0];
const brief = '.github/ISSUE_TEMPLATE/workboard-brief.md';
const paths = ['README.md', 'AGENTS.md', brief];
const exact = value => typeof value === 'string' && SHA.test(value);

// Compare object identities, not working files: no checkout filters, links or
// reads of unrelated private content. Quoted Git paths stay opaque map keys.
function tree(repo, ref) {
  check(exact(ref) && git(repo, 'rev-parse', '--verify', `${ref}^{commit}`).trim() === ref, 'unknown commit');
  const entries = new Map();
  for (const row of git(repo, 'ls-tree', '-r', '--full-tree', ref).split('\n')) {
    if (!row) continue;
    const [meta, path] = row.split('\t');
    check(path && !entries.has(path), 'ambiguous tree');
    entries.set(path, meta);
  }
  return entries;
}
function text(repo, entries, path) {
  const match = /^100644 blob ([0-9a-f]{40})$/.exec(entries.get(path));
  check(match, `missing or unsafe: ${path}`);
  const value = git(repo, 'cat-file', 'blob', match[1]);
  check(!/[\0\uFFFD]/.test(value), `unreadable: ${path}`);
  return value;
}
function identity(board) {
  check(boardScope(board) && board.split('/')[1].length <= 100 && !/\.git$/i.test(board), 'invalid board');
  return board.split('/');
}
export function starterFiles(core, source, board) {
  const [owner, name] = identity(board);
  const entries = tree(core, source);
  const files = {};
  for (const path of paths) {
    const original = text(core, entries, `templates/board/${path === brief ? 'workboard-brief.md' : path}`);
    files[path] = original.replaceAll('{{BOARD_OWNER}}', owner).replaceAll('{{BOARD_NAME}}', name)
      .replaceAll('{{CORE_COMMIT}}', source);
    check(!files[path].includes('{{'), `unknown token: ${path}`);
  }
  return files;
}
// Only clean prefixes may resume. A migrated starter is checked by
// inspectTransition instead, never repaired from the original templates.
export function inspectSetup({ core, source, board, repo, base }) {
  const expected = starterFiles(core, source, board);
  const entries = tree(repo, base);
  check(entries.size <= paths.length, 'not a three-file starter');
  const missing = paths.slice(entries.size);
  for (const path of paths.slice(0, entries.size)) {
    check(text(repo, entries, path) === expected[path], `owner review: ${path}`);
  }
  return { status: missing.length ? 'INCOMPLETE' : 'COMPLETE', missing };
}
function quick(input, entries) {
  const { core, source, board, repo } = input;
  check(!entries.has('workboard-adopter-release.json') && !entries.has('workboard-capabilities.json'), 'mixed installation');
  const original = starterFiles(core, source, board);
  const readme = text(repo, entries, 'README.md');
  const agents = text(repo, entries, 'AGENTS.md');
  // The form is owner-editable. Verify its presence and mode, then bind its
  // exact base blob in verifyTree rather than regenerating it from Core.
  text(repo, entries, brief);
  const once = (value, token) => value.split(token).length === 2;
  const fixed = 'This board follows Workboard Core at one fixed commit:';
  const old = ` It follows\nWorkboard Core at commit \`${source}\`; read \`docs/workboard-workflow.md\`\nand \`docs/intake-guide.md\` at that commit in\nhttps://github.com/2xgrowthagency/workboard-core before handling briefs.`;
  const pin = `\nWorkboard Core commit: \`${source}\`\n`;
  const legacy = once(original['README.md'], fixed) && once(original['AGENTS.md'], old);
  check(original['README.md'].includes(pin) && (legacy || (once(original['README.md'], intro)
    && once(original['AGENTS.md'], section))), 'unsupported starter generation');
  check(once(readme, 'Workboard Core commit:') && readme.includes(pin), 'owner review: README.md pin');
  if (agents.includes(marker) || readme.includes(intro)) {
    check(once(agents, marker) && agents.includes(section) && once(readme, intro)
      && !agents.includes('Workboard Core at commit') && !readme.includes('This board follows Workboard Core'),
      'owner review: incomplete or conflicting shared references');
    return {};
  }
  check(legacy && once(readme, 'This board follows Workboard Core') && readme.includes(`\n${fixed}\n`),
    'owner review: README.md reference');
  check(once(agents, 'Workboard Core at commit') && agents.includes(`${old}\n`), 'owner review: AGENTS.md reference');
  return { 'README.md': readme.replace(fixed, intro), 'AGENTS.md': agents.replace(old, `\n\n${section.trimEnd()}`) };
}
function full({ core, source, repo }, entries) {
  const release = loadRelease(core, source);
  check(release.manifest.protocol_version === '2.0.0', 'unsupported inventory generation');
  const installed = tree(core, source);
  const conflicts = [...release.files.keys()].filter(path => entries.get(path) !== installed.get(path));
  check(!conflicts.length, `owner review: ${conflicts.join(', ')}`);
  const agents = text(repo, entries, 'AGENTS.md');
  const prefix = `${section}\n`;
  if (agents.startsWith(prefix) && !agents.slice(prefix.length).includes(marker)) return {};
  check(agents.trim() && !agents.includes(marker), 'owner review: ambiguous AGENTS.md');
  check((prefix + agents).trim().split(/\s+/).length <= 500, 'owner review: AGENTS.md exceeds 500 words');
  return { 'AGENTS.md': prefix + agents };
}

// Inputs are fresh trusted base observations, never fields from the PR.
export function inspectTransition(input) {
  const { board, id, kind, base, repo, owner, state } = input;
  identity(board);
  check(Number.isSafeInteger(id) && id > 0 && humanLogin(owner) && input.private === true
    && input.identityVerified === true && input.sourceVerified === true, 'unverified board, owner or source');
  check(['quick', 'full'].includes(kind), 'unknown installation');
  if (['paused', 'declined'].includes(state)) return { status: 'HELD', reason: state, changes: {} };
  check(state === 'eligible' && input.policyClear === true, 'owner review: uncertain policy or pending change');
  const entries = tree(repo, base);
  if (entries.has(POLICY)) {
    const policy = validatePolicy(parseJSON(text(repo, entries, POLICY)));
    check(policy.board === board && policy.base === input.branch && (!policy.owner || policy.owner === owner),
      'conflicting board policy');
    if (policy.mode !== 'off' && policy.opt_in && policy.paused) return { status: 'HELD', reason: 'paused', changes: {} };
    check(!policy.shared_owner_login || input.sharedLogin !== false, 'shared owner login');
  }
  if (entries.has(PIN)) {
    const pin = parseJSON(text(repo, entries, PIN));
    check(kind === 'full' && pin.commit === input.source && input.pinVerified === true, 'unverified installed pin');
  }
  const changes = kind === 'quick' ? quick(input, entries) : full(input, entries);
  return { status: Object.keys(changes).length ? 'UNCONVERTED' : 'FOLLOWING', changes };
}

function verifyTree({ repo, base }, changes, revision) {
  const before = tree(repo, base);
  const after = tree(repo, revision);
  check(before.size === after.size, 'unexpected file count');
  for (const [path, meta] of before) {
    if (Object.hasOwn(changes, path)) check(text(repo, after, path) === changes[path], `unexpected edit: ${path}`);
    else check(after.get(path) === meta, `unexpected change: ${path}`);
  }
}

export async function checkTransition(input, pr, client) {
  const plan = inspectTransition(input);
  check(plan.status === 'UNCONVERTED', 'no eligible migration');
  check(pr.board === input.board && pr.id === input.id && pr.base === input.base && pr.open === true
    && pr.onlyProposal === true && pr.checksPassed === true && pr.historyComplete === true
    && exact(pr.head) && git(input.repo, 'rev-list', '--parents', '-1', pr.head).trim() === `${pr.head} ${input.base}`,
    'uncertain proposal or stale base');
  verifyTree(input, plan.changes, pr.head);
  const { data, publication } = await currentRules(client);
  check(pr.publication === publication && pr.release === data.commit, 'publication changed');
  check(Array.isArray(pr.records) && pr.records.every(r => r?.kind !== 'comment' || typeof r.viaApp === 'boolean'),
    'incomplete decision metadata');
  const shared = input.sharedLogin !== false || [pr.author, pr.qaActor].some(actor =>
    typeof actor !== 'string' || !actor.trim() || actor.toLowerCase() === input.owner.toLowerCase());
  const consent = evaluateOwnerConsent({ expectedBoard: input.board, expectedBase: input.base,
    expectedPr: pr.number, expectedRelease: data.commit, expectedHead: pr.head, expectedOwner: input.owner,
    records: pr.records, sharedLogin: shared, separateConfirmation: pr.confirmation });
  check(consent.valid, consent.blockers.join(', '));
  check(!consent.separate_confirmation_required || pr.humanConfirmed === true, 'confirm human intent separately');
  return { status: 'CHECKED_ONLY', board: input.board, id: input.id, base: input.base, head: pr.head,
    number: pr.number, publication, release: data.commit, activation_authorized: false };
}

export function verifyTransition(input, checked, merged) {
  check(checked.status === 'CHECKED_ONLY' && checked.id === input.id && checked.board === input.board
    && checked.base === input.base && merged.id === checked.id && merged.board === checked.board
    && merged.number === checked.number && merged.head === checked.head && merged.base === checked.base
    && merged.private === true && merged.confirmed === true, 'unconfirmed merge');
  const plan = inspectTransition(input);
  check(plan.status === 'UNCONVERTED', 'missing transition baseline');
  verifyTree(input, plan.changes, merged.commit);
  return inspectTransition({ ...input, base: merged.commit });
}
