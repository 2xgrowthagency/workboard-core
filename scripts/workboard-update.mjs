#!/usr/bin/env node
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { chmodSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { canonical, digest, git, readChannel, trustedSnapshot } from './workboard-channel.mjs';
import { inspectAdopter, loadRelease, SHA, json, requireThat as ensure, keys as exact } from './workboard-adopter.mjs';
import { isMainModule, parseJsonWithoutDuplicateKeys as parseJSON } from './check-workboard-capabilities.mjs';
import { validateQaReceipt } from './check-qa-receipt.mjs';
import { boardScope, evaluateOwnerConsent, humanLogin } from './check-owner-acceptance.mjs';

export const PIN = '.workboard-update/pin.json';
export const POLICY = '.workboard-update/policy.json';
export const CUSTODY = 'workboard-update/custody';
function plain(repo, path) {
  let at = repo;
  for (const part of path.split('/')) {
    at = join(at, part); const s = lstatSync(at);
    ensure(!s.isSymbolicLink(), `symlink forbidden: ${path}`);
  }
  ensure(lstatSync(at).isFile(), `regular file required: ${path}`);
  return readFileSync(at, 'utf8');
}
export function validatePolicy(p) {
  exact(p, ['schema_version', 'board', 'base', 'mode', 'cadence', 'paused', 'opt_in', 'owner', 'shared_owner_login', 'merger', 'brief', 'required_checks', 'protected_paths', 'reauthorizations'], 'policy');
  ensure(p.schema_version === 1 && boardScope(p.board) && /^[\w.-]+$/.test(p.base)
    && p.base !== '.' && !p.base.includes('..') && !p.base.endsWith('.lock'), 'invalid board scope');
  ensure(['off', 'notes', 'proposals'].includes(p.mode) && ['manual', 'weekly'].includes(p.cadence)
    && typeof p.paused === 'boolean' && typeof p.opt_in === 'boolean'
    && typeof p.shared_owner_login === 'boolean', 'invalid mode or opt-in');
  ensure(Array.isArray(p.required_checks) && new Set(p.required_checks).size === p.required_checks.length
    && p.required_checks.every(x => typeof x === 'string' && x.trim()), 'invalid required checks');
  ensure(Array.isArray(p.protected_paths) && p.protected_paths.every(x => typeof x === 'string'
    && /^[\w./-]+$/.test(x) && x.split('/').every(s => s && s !== '.' && s !== '..')), 'invalid protected paths');
  ensure(Array.isArray(p.reauthorizations) && p.reauthorizations.every(x => {
    exact(x, ['commit', 'attempt'], 'reauthorization');
    return SHA.test(x.commit) && Number.isSafeInteger(x.attempt) && x.attempt > 0;
  }) && new Set(p.reauthorizations.map(x => x.commit)).size === p.reauthorizations.length, 'invalid reauthorization');
  if (p.mode === 'proposals') {
    ensure(p.opt_in && /^[\w-]+$/.test(p.merger) && p.required_checks.length > 0
      && typeof p.brief === 'string' && new RegExp(`^https://github\\.com/${p.board.replaceAll('.', '\\.')}\\/issues/\\d+$`).test(p.brief), 'proposals require opt-in, named merger, board brief and actual required CI');
    ensure(humanLogin(p.owner), 'proposals require an accountable human board owner');
  } else {
    ensure(p.merger === null || typeof p.merger === 'string', 'invalid merger');
    ensure(p.owner === null || humanLogin(p.owner), 'invalid board owner');
  }
  return p;
}
function protectedPath(p, path) {
  return path === '.github' || path.startsWith('.github/') || path === '.workboard-update'
    || path.startsWith('.workboard-update/') && path !== PIN
    || ['AGENTS.md', 'STRATEGY.md', 'projects.yaml'].includes(path)
    || path.startsWith('.env') || p.protected_paths.some(x => path === x || path.startsWith(`${x}/`));
}
export function enabled(p, trigger) {
  validatePolicy(p); ensure(['manual', 'weekly'].includes(trigger), 'unknown trigger');
  if (p.mode === 'off' || p.paused || !p.opt_in || trigger === 'weekly' && p.cadence !== 'weekly') return false;
  return true;
}
function trackedJSON(repo, path) {
  ensure(git(repo, 'ls-tree', 'HEAD', '--', path).startsWith('100644 blob '), `reviewed tracked pin or policy input required: ${path}`);
  const bytes = plain(repo, path);
  ensure(bytes === git(repo, 'show', `HEAD:${path}`), `uncommitted trusted input: ${path}`);
  return parseJSON(bytes);
}
function pinAt(repo) { return trackedJSON(repo, PIN); }
export function proposalKey(p, target) {
  const attempt = p.reauthorizations.find(x => x.commit === target)?.attempt ?? 0;
  return digest(canonical({ board: p.board, target, attempt }));
}
export function reconcile(p, target, state) {
  ensure(SHA.test(state.base) && Array.isArray(state.proposals) && Array.isArray(state.branches)
    && state.branches.every(x => typeof x === 'string' && x.length)
    && state.proposals.every(x => x && ['open', 'closed'].includes(x.state) && typeof x.merged === 'boolean'
      && typeof x.branch === 'string' && SHA.test(x.head) && SHA.test(x.base)), 'incomplete board observation');
  const key = proposalKey(p, target); const branch = `workboard-update/proposal-${key}`;
  const open = state.proposals.filter(x => x.state === 'open');
  if (open.length) return { status: 'WAIT_OPEN', key, branch };
  const prior = state.proposals.filter(x => x.branch === branch);
  if (prior.length) return { status: prior.some(x => !x.merged) ? 'DECLINED' : 'ALREADY_PROPOSED', key, branch };
  if (state.branches.includes(branch)) return { status: 'UNKNOWN_RESULT', key, branch };
  return { status: 'ELIGIBLE', key, branch };
}
export function plan({ repo, core, snapshot, policy, trigger = 'manual' }) {
  if (!enabled(policy, trigger)) return { status: 'INACTIVE', activation_authorized: false };
  ensure(realpathSync(repo) === realpathSync(git(repo, 'rev-parse', '--show-toplevel').trim()), 'exact board root required');
  ensure(git(repo, 'status', '--porcelain=v1', '--untracked-files=all').trim() === '', 'clean board required');
  const base = git(repo, 'rev-parse', 'HEAD').trim();
  ensure(SHA.test(base), 'exact board base required');
  if (policy.mode === 'proposals') {
    const accepted = pinAt(repo);
    const attestation = trackedJSON(repo, '.workboard-update/readiness.json');
    ensure(attestation.identity === 'consistent' && attestation.authority === 'single_writer'
      && attestation.scheduler === 'disabled', 'safe board-local custody and disabled scheduler required');
    const inspected = inspectAdopter({ repo, release: loadRelease(core, accepted.commit), attestation });
    ensure(inspected.status !== 'BLOCKED', `unsafe baseline readiness: ${inspected.blockers.join(',')}`);
  }
  const result = readChannel({ core, snapshot, ...(policy.mode === 'proposals' ? { repo, pin: pinAt(repo) } : {}) });
  if (policy.mode === 'notes') return { status: 'NOTES', publication: snapshot, entries: result.entries,
    channel_status: result.channel_status, patch: '', activation_authorized: false };
  if (result.channel_status !== 'UPDATE_AVAILABLE') return { status: result.channel_status,
    blockers: result.blockers, base, publication: snapshot,
    review_existing_proposals: result.blockers.some(x => x.startsWith('withdrawn_release:')), activation_authorized: false };
  const release = loadRelease(core, result.proposed_pin.commit);
  for (const path of release.files.keys()) ensure(!protectedPath(policy, path), `protected release path: ${path}`);
  ensure(result.readiness_status === 'UPGRADE_REQUIRED', 'unexpected readiness');
  return { status: 'PLANNED', base, publication: snapshot, pin: result.proposed_pin,
    prior_pin: pinAt(repo), patch: result.patch, patch_sha256: digest(result.patch),
    key: proposalKey(policy, release.commit), branch: `workboard-update/proposal-${proposalKey(policy, release.commit)}`,
    readiness_status: result.readiness_status, activation_authorized: false };
}
// Only the already trusted adapter constructs trees. Candidate output is never
// interpreted as a patch, file list, Git command, authority or publication input.
export function candidate({ repo, core, proposal, policy, directory }) {
  ensure(proposal.status === 'PLANNED', 'no compatible proposal');
  ensure(git(repo, 'rev-parse', 'HEAD').trim() === proposal.base && git(repo, 'status', '--porcelain').trim() === '', 'stale or dirty base');
  ensure(digest(proposal.patch) === proposal.patch_sha256, 'patch digest mismatch');
  const destination = resolve(directory);
  directory = join(realpathSync(dirname(destination)), basename(destination));
  ensure([repo, core].every(source => directory !== realpathSync(source) && !directory.startsWith(`${realpathSync(source)}/`)),
    'candidate must be outside source repositories');
  git(repo, 'clone', '--quiet', '--no-local', '--no-hardlinks', '--no-checkout', repo, directory);
  try {
    git(directory, 'checkout', '--quiet', '--detach', proposal.base);
    const write = spawnSync('git', ['-C', directory, 'apply', '-'], { input: proposal.patch, encoding: 'utf8' });
    ensure(write.status === 0, 'patch apply failed');
    mkdirSync(join(directory, dirname(PIN)), { recursive: true });
    writeFileSync(join(directory, PIN), json(proposal.pin)); chmodSync(join(directory, PIN), 0o644);
    const release = loadRelease(core, proposal.pin.commit);
    for (const [path, bytes] of release.files) {
      ensure(!protectedPath(policy, path), `protected candidate path: ${path}`);
      ensure(digest(plain(directory, path)) === digest(bytes), `candidate bytes mismatch: ${path}`);
      ensure((lstatSync(join(directory, path)).mode & 0o100 ? '100755' : '100644') === release.modes.get(path), `candidate mode mismatch: ${path}`);
    }
    const changed = git(directory, 'diff', '--name-only', '-z', proposal.base).split('\0').filter(Boolean);
    const untracked = git(directory, 'ls-files', '--others', '--exclude-standard', '-z').split('\0').filter(Boolean);
    const paths = [...new Set([...changed, ...untracked])].sort();
    ensure(paths.includes(PIN) && paths.every(path => path === PIN || release.files.has(path) && !protectedPath(policy, path)), 'candidate escapes allowlist');
    git(directory, 'add', '--', ...paths);
    const tree = git(directory, 'write-tree').trim();
    // Only the tree is published; never inherit a runner's account for this disposable commit.
    const commitResult = spawnSync('git', ['-C', directory, 'commit-tree', tree, '-p', proposal.base], {
      input: 'chore(core): isolated verified update candidate\n', encoding: 'utf8',
      env: { ...process.env, GIT_AUTHOR_NAME: 'Core update candidate', GIT_AUTHOR_EMAIL: 'candidate@example.invalid',
        GIT_COMMITTER_NAME: 'Core update candidate', GIT_COMMITTER_EMAIL: 'candidate@example.invalid' },
    });
    ensure(commitResult.status === 0 && SHA.test(commitResult.stdout.trim()), 'candidate commit failed');
    git(directory, 'checkout', '--quiet', '--detach', commitResult.stdout.trim());
    return { tree, paths, directory };
  } catch (error) { rmSync(directory, { recursive: true, force: true }); throw error; }
}
function sameObservation(state, expected) { ensure(state.base === expected, 'stale board base'); }
export async function publish({ repo, core, policy, trigger = 'manual', validated, transport, snapshot, currentSnapshot }) {
  ensure(typeof currentSnapshot === 'function', 'fresh publication observation required');
  ensure(validated && SHA.test(validated.base) && SHA.test(validated.publication), 'isolated validation binding required');
  ensure(snapshot === validated.publication, 'channel changed after validation');
  const initial = plan({ repo, core, snapshot, policy, trigger });
  if (initial.status !== 'PLANNED') return initial;
  ensure(initial.base === validated.base && initial.key === validated.key && validated.success === true, 'validation failed or stale');
  let state = await transport.observe(policy); sameObservation(state, initial.base);
  let decision = reconcile(policy, initial.pin.commit, state);
  if (decision.status !== 'ELIGIBLE') return { ...decision, activation_authorized: false };
  const owner = randomUUID(); let acquired = false; let uncertain = false;
  const temporary = mkdtempSync(join(tmpdir(), 'workboard-writer-'));
  try {
    await transport.acquire(policy, initial.base, owner); acquired = true;
    state = await transport.observe(policy); sameObservation(state, initial.base);
    decision = reconcile(policy, initial.pin.commit, state);
    ensure(decision.status === 'ELIGIBLE', `proposal no longer eligible: ${decision.status}`);
    const fresh = plan({ repo, core, snapshot, policy, trigger });
    ensure(canonical(fresh) === canonical(initial), 'proposal changed under custody');
    const built = candidate({ repo, core, proposal: fresh, policy, directory: join(temporary, 'candidate') });
    ensure(built.tree === validated.tree, 'validated tree differs from trusted reconstruction');
    state = await transport.observe(policy); sameObservation(state, initial.base);
    ensure(reconcile(policy, initial.pin.commit, state).status === 'ELIGIBLE', 'publication observation changed');
    // A branch is a durable intent marker. Once it exists, an absent PR means
    // UNKNOWN_RESULT, never permission to resend a possibly accepted write.
    ensure(await currentSnapshot() === snapshot, 'channel changed before branch creation');
    let head;
    try { head = await transport.createBranch(policy, fresh, built); }
    catch (error) { uncertain = true; throw error; }
    ensure(SHA.test(head), 'unknown branch result');
    state = await transport.observe(policy); sameObservation(state, initial.base);
    ensure(!state.proposals.some(x => x.state === 'open'), 'another proposal appeared');
    ensure(await currentSnapshot() === snapshot, 'channel changed before proposal creation');
    let pr;
    try { pr = await transport.createProposal(policy, fresh, built, head); }
    catch (error) { uncertain = true; throw error; }
    ensure(pr && pr.head === head && pr.base === initial.base && pr.branch === fresh.branch && pr.state === 'open', 'proposal readback mismatch');
    return { status: 'PROPOSED', key: fresh.key, base: initial.base, head, tree: built.tree, proposal: pr,
      paths: built.paths, activation_authorized: false, merge_authorized: false };
  } finally {
    rmSync(temporary, { recursive: true, force: true });
    if (acquired && !uncertain) await transport.release(policy, owner);
  }
}
export function readiness({ policy, proposal, observation, receipt, ownerRecords = [], separateConfirmation = null }) {
  validatePolicy(policy);
  const blockers = [];
  if (!policy.opt_in || policy.paused || policy.mode !== 'proposals') blockers.push('inactive_policy');
  if (!SHA.test(proposal.head) || !SHA.test(proposal.base) || proposal.head !== observation.head || proposal.base !== observation.base) blockers.push('stale_base_or_head');
  if (!Number.isSafeInteger(proposal.number) || proposal.number <= 0 || proposal.number !== observation.number
    || !SHA.test(proposal.release) || proposal.release !== observation.release) blockers.push('stale_or_mismatched_proposal_binding');
  if (typeof observation.author !== 'string' || !observation.author.trim()) blockers.push('known_author_required');
  if (!policy.merger) blockers.push('named_merger_required');
  if (observation.open_proposals !== 1 || observation.mergeable !== true) blockers.push('ambiguous_proposal');
  for (const name of policy.required_checks) {
    const checks = observation.checks?.filter(c => c.name === name) ?? [];
    if (checks.length !== 1 || checks[0].head !== proposal.head || checks[0].status !== 'completed'
      || checks[0].conclusion !== 'success' || checks[0].source !== 'github-actions') blockers.push(`actual_ci_required:${name}`);
  }
  const qa = validateQaReceipt({ text: receipt, expectedHead: proposal.head, author: observation.author, expectedVerdict: 'PASS' });
  if (!qa.valid) blockers.push('fresh_non_author_qa_required');
  const ownerLower = typeof policy.owner === 'string' ? policy.owner.toLowerCase() : '';
  const sharedLogin = policy.shared_owner_login !== false
    || observation.shared_login === true
    || (ownerLower && typeof observation.author === 'string' && observation.author.toLowerCase() === ownerLower)
    || (ownerLower && typeof observation.qa_actor === 'string' && observation.qa_actor.toLowerCase() === ownerLower)
    || (ownerLower && typeof observation.token_login === 'string' && observation.token_login.toLowerCase() === ownerLower);
  const consent = evaluateOwnerConsent({
    expectedBoard: policy.board,
    expectedBase: proposal.base,
    expectedPr: proposal.number,
    expectedRelease: proposal.release,
    expectedHead: proposal.head,
    expectedOwner: policy.owner,
    records: ownerRecords,
    sharedLogin,
    separateConfirmation,
  });
  for (const blocker of consent.blockers) blockers.push(blocker);
  return {
    status: blockers.length ? 'BLOCKED' : 'READY_FOR_NAMED_MERGER',
    head: proposal.head,
    base: proposal.base,
    pr: proposal.number,
    release: proposal.release,
    owner: policy.owner,
    merger: policy.merger,
    separate_confirmation_required: consent.separate_confirmation_required,
    blockers,
    merge_authorized: false,
    activation_authorized: false,
  };
}

export function proposalBody(p, proposal, built) {
  return `Reviewed portable Core update. No activation or automatic merge.\n\nBoard brief: ${p.brief}\nAccountable owner: ${p.owner}\nNamed merger: ${p.merger}\nProposal key: ${proposal.key}\nRelease commit: ${proposal.pin.commit}\nPermissions: repository-scoped contents and pull-request write only; no merge, workflow-dispatch, settings or activation authority.\n\nPrior pin:\n\`\`\`json\n${json(proposal.prior_pin)}\`\`\`\nProposed pin:\n\`\`\`json\n${json(proposal.pin)}\`\`\`\n\nMigration: backward-compatible; every intervening release verified.\nChanged paths:\n${built.paths.map(x => `- \`${x}\``).join('\n')}\n\nIsolated checks passed for tree ${built.tree}; this is not hosted CI, QA or owner acceptance. Require actual successful GitHub Actions checks (${p.required_checks.join(', ')}), fresh NON-AUTHOR QA <full head SHA>: PASS with verifier on the next line, authenticated explicit owner acceptance from \`${p.owner}\` bound to this board, base, PR, release and full head (plus separate out-of-band confirmation if the owner and any agent share a login), and the named merger. Recheck board base, proposal head, revocation and channel withdrawal immediately before merge.\n\nOwner acceptance format on this PR:\n\`\`\`text\nOWNER ACCEPT <full 40-char PR head SHA>: ACCEPT\nBoard: ${p.board}\nBase: ${proposal.base}\nPR: #<PR number>\nRelease: ${proposal.pin.commit}\nOwner: ${p.owner}\n\`\`\`\n\nRollback: pause proposals and suppress this release in reviewed board policy; review a revert of this proposal commit restoring managed files and ${PIN} together with fresh CI, non-author QA, owner acceptance and named merger. Verify prior immutable bytes/modes and pin, run board tests and a no-write smoke brief; keep dispatch disabled under operator control. Never reset refusal history or enable runtime. Read back the merged pin before recording adoption.\n`;
}

// This transport has one repository scope and no merge, workflow-dispatch,
// permission, issue-edit or arbitrary URL operation.
export class GitHubTransport {
  constructor(board, token) {
    ensure(boardScope(board) && token, 'scoped board token required');
    this.board = board; this.token = token; this.owned = null;
  }
  async api(method, suffix, body) {
    ensure((suffix === '' || suffix.startsWith('/')) && !suffix.includes('..') && !suffix.includes('?page=0'), 'invalid scoped API path');
    const r = await fetch(`https://api.github.com/repos/${this.board}${suffix}`, {
      method, redirect: 'error', signal: AbortSignal.timeout(20000),
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    ensure(r.ok, `board API failed: ${method} ${suffix.split('?')[0]} (${r.status}); reconcile before retrying writes`);
    return r.status === 204 ? null : r.json();
  }
  async pages(path) {
    const all = [];
    for (let page = 1; page <= 1000; page++) {
      const rows = await this.api('GET', `${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
      ensure(Array.isArray(rows), 'incomplete paginated observation'); all.push(...rows);
      if (rows.length < 100) return all;
    }
    throw new Error('board history too large; no complete observation');
  }
  async observe(p) {
    ensure(p.board === this.board, 'board scope mismatch');
    const repository = await this.api('GET', '');
    ensure(repository.full_name === this.board && repository.private === true && repository.default_branch === p.base,
      'private board and reviewed default branch required');
    const base = await this.api('GET', `/git/ref/heads/${p.base}`);
    const pulls = await this.pages('/pulls?state=all');
    const refs = await this.pages('/branches');
    // All update-namespace proposals count, even if their body/key was edited.
    const proposals = pulls.filter(x => x.head?.ref?.startsWith('workboard-update/')).map(x => ({
      number: x.number, branch: x.head.ref, head: x.head.sha, base: x.base.sha, state: x.state, merged: Boolean(x.merged_at), url: x.html_url,
    }));
    return { base: base.object.sha, proposals, branches: refs.map(x => x.name) };
  }
  async acquire(p, base, owner) {
    ensure(p.board === this.board && !this.owned, 'custody scope mismatch');
    const commit = await this.api('GET', `/git/commits/${base}`);
    const lock = await this.api('POST', '/git/commits', { message: `Workboard update custody ${owner}`, tree: commit.tree.sha, parents: [base] });
    const ref = await this.api('POST', '/git/refs', { ref: `refs/heads/${CUSTODY}`, sha: lock.sha });
    ensure(ref.object.sha === lock.sha, 'unknown custody result');
    this.owned = { owner, sha: lock.sha };
  }
  async release(p, owner) {
    ensure(p.board === this.board && this.owned?.owner === owner, 'not custody owner');
    const lock = await this.api('GET', `/git/ref/heads/${CUSTODY}`);
    ensure(lock.object.sha === this.owned.sha, 'custody changed; manual reconciliation required');
    await this.api('DELETE', `/git/refs/heads/${CUSTODY}`); this.owned = null;
  }
  async createBranch(p, proposal, built) {
    const commit = await this.api('GET', `/git/commits/${proposal.base}`);
    const tree = await this.api('POST', '/git/trees', { base_tree: commit.tree.sha, tree: built.paths.map(path => ({
      path, mode: path === PIN ? '100644' : (lstatSync(join(built.directory, path)).mode & 0o100 ? '100755' : '100644'),
      type: 'blob', content: plain(built.directory, path),
    })) });
    ensure(tree.sha === built.tree, 'host tree differs from verified tree');
    const head = await this.api('POST', '/git/commits', { message: 'chore(core): propose verified portable update', tree: tree.sha, parents: [proposal.base] });
    await this.api('POST', '/git/refs', { ref: `refs/heads/${proposal.branch}`, sha: head.sha });
    return head.sha;
  }
  async review(p, number, expected) {
    ensure(p.board === this.board && Number.isSafeInteger(number) && number > 0, 'invalid proposal scope');
    const pr = await this.api('GET', `/pulls/${number}`);
    ensure(pr.state === 'open' && pr.head.repo.full_name === p.board && pr.base.repo.full_name === p.board
      && pr.base.ref === p.base && pr.head.ref === expected.branch, 'proposal scope or branch mismatch');
    const state = await this.observe(p);
    const commit = await this.api('GET', `/git/commits/${pr.head.sha}`);
    ensure(commit.tree.sha === expected.tree && commit.parents.length === 1 && commit.parents[0].sha === expected.base,
      'proposal edits or stale parent require fresh validation');
    const runs = []; let page = 1;
    for (; page <= 1000; page++) {
      const result = await this.api('GET', `/commits/${pr.head.sha}/check-runs?per_page=100&page=${page}`);
      ensure(Array.isArray(result.check_runs) && Number.isSafeInteger(result.total_count), 'unreadable actual CI');
      runs.push(...result.check_runs);
      if (runs.length >= result.total_count) break;
      ensure(result.check_runs.length > 0, 'incomplete actual CI');
    }
    ensure(page <= 1000, 'incomplete actual CI');
    const comments = await this.pages(`/issues/${number}/comments`);
    const reviews = await this.pages(`/pulls/${number}/reviews`);
    const receipts = comments.filter(c => {
      const qa = validateQaReceipt({ text: c.body, expectedHead: pr.head.sha, author: pr.user.login });
      return qa.valid && qa.receipt.verifier.toLowerCase() === c.user.login.toLowerCase();
    });
    ensure(receipts.length === 1 && validateQaReceipt({ text: receipts[0].body, expectedHead: pr.head.sha,
      author: pr.user.login, expectedVerdict: 'PASS' }).valid, 'one authenticated current-head QA PASS required');
    const release = expected.release ?? expected.pin?.commit;
    ensure(SHA.test(release), 'expected release commit required');
    const ownerRecords = [
      ...comments.map(c => ({
        kind: 'comment',
        actor: c.user?.login ?? '',
        actorType: c.user?.type ?? 'User',
        viaApp: Boolean(c.performed_via_github_app),
        authenticated: true,
        text: c.body ?? '',
      })),
      ...reviews.map(r => ({
        kind: 'review',
        actor: r.user?.login ?? '',
        actorType: r.user?.type ?? 'User',
        viaApp: Boolean(r.performed_via_github_app),
        authenticated: true,
        state: r.state ?? '',
        head: r.commit_id ?? null,
        text: r.body ?? '',
      })),
    ];
    const fresh = await this.api('GET', `/pulls/${number}`);
    const finalBase = await this.api('GET', `/git/ref/heads/${p.base}`);
    ensure(fresh.state === 'open' && fresh.head.sha === pr.head.sha && fresh.base.sha === pr.base.sha
      && finalBase.object.sha === state.base, 'proposal changed during readiness observation');
    return {
      proposal: { head: pr.head.sha, base: pr.base.sha, number: pr.number, release },
      receipt: receipts[0].body,
      ownerRecords,
      observation: {
        head: pr.head.sha,
        base: state.base,
        number: pr.number,
        release,
        author: pr.user.login,
        qa_actor: receipts[0].user.login,
        open_proposals: state.proposals.filter(x => x.state === 'open').length,
        mergeable: pr.mergeable === true,
        checks: runs.map(c => ({ name: c.name, head: c.head_sha, status: c.status,
          conclusion: c.conclusion, source: c.app?.slug })),
      },
    };
  }
  async createProposal(p, proposal, built, head) {
    const pr = await this.api('POST', '/pulls', { title: 'chore(core): propose verified portable update', head: proposal.branch,
      base: p.base, body: proposalBody(p, proposal, built), draft: false, maintainer_can_modify: false });
    const readback = await this.api('GET', `/pulls/${pr.number}`);
    return { number: readback.number, head: readback.head.sha, branch: readback.head.ref, base: readback.base.sha,
      state: readback.state, merged: Boolean(readback.merged_at), url: readback.html_url };
  }
}

export async function main(argv) {
  try {
    const [command, ...rest] = argv; const options = {};
    ensure(['prepare', 'publish', 'ready'].includes(command), 'expected prepare, publish or ready');
    for (let i = 0; i < rest.length; i += 2) {
      ensure(['--repo', '--core', '--trigger', '--out', '--validated', '--pr', '--confirmation'].includes(rest[i]) && rest[i + 1]
        && !Object.hasOwn(options, rest[i]), 'unknown, duplicate or missing option'); options[rest[i]] = rest[i + 1];
    }
    const repo = realpathSync(options['--repo']);
    const policy = validatePolicy(trackedJSON(repo, POLICY)); const trigger = options['--trigger'] ?? 'manual';
    if (!enabled(policy, trigger)) { process.stdout.write(json({ status: 'INACTIVE', activation_authorized: false })); return 0; }
    const core = realpathSync(options['--core']);
    const snapshot = await trustedSnapshot(core);
    const proposal = plan({ repo, core, snapshot, policy, trigger });
    let report = proposal;
    if (command === 'prepare' && proposal.status === 'PLANNED') {
      ensure(options['--out'], 'candidate directory required');
      const built = candidate({ repo, core, proposal, policy, directory: resolve(options['--out']) });
      report = { status: 'CANDIDATE', base: proposal.base, publication: snapshot, key: proposal.key, tree: built.tree,
        paths: built.paths, activation_authorized: false };
    } else if (command === 'ready' && proposal.status === 'PLANNED') {
      const temporary = mkdtempSync(join(tmpdir(), 'workboard-ready-'));
      try {
        const built = candidate({ repo, core, proposal, policy, directory: join(temporary, 'candidate') });
        const transport = new GitHubTransport(policy.board, process.env.WORKBOARD_UPDATE_TOKEN);
        const observed = await transport.review(policy, Number(options['--pr']), { ...proposal, tree: built.tree });
        ensure(await trustedSnapshot(core) === snapshot, 'channel changed before readiness readback');
        let separateConfirmation = null;
        if (options['--confirmation']) {
          const confirmationPath = resolve(options['--confirmation']);
          const stat = lstatSync(confirmationPath);
          ensure(!stat.isSymbolicLink() && stat.isFile(), 'confirmation must be a regular non-symlink file');
          separateConfirmation = parseJSON(readFileSync(confirmationPath, 'utf8'));
        }
        report = readiness({ policy, ...observed, separateConfirmation });
      } finally { rmSync(temporary, { recursive: true, force: true }); }
    } else if (command === 'publish' && proposal.status === 'PLANNED') {
      const validated = parseJSON(readFileSync(options['--validated'], 'utf8'));
      report = await publish({ repo, core, policy, trigger, snapshot, validated,
        transport: new GitHubTransport(policy.board, process.env.WORKBOARD_UPDATE_TOKEN), currentSnapshot: () => trustedSnapshot(core) });
    }
    process.stdout.write(json(report)); return report.status === 'BLOCKED' ? 2 : 0;
  } catch (error) {
    process.stderr.write(json({ status: 'BLOCKED', reason: error.message, patch: '', activation_authorized: false })); return 2;
  }
}
if (isMainModule(process.argv[1], import.meta.url)) process.exitCode = await main(process.argv.slice(2));
