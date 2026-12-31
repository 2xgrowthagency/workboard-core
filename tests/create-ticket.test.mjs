// Intent: https://github.com/2xgrowthagency/workboard-core/issues/100. An agent
// on an independent board finds one ticket skill without a company repository,
// fills in the canonical nine-field brief, and holds when a decision is missing.
// Whether an agent obeys the prose needs a live trial; these checks keep the
// path to the skill, its worked drafts and its holds true to the files it uses.
import './helpers/git-isolation.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { starterFiles } from '../scripts/board-transition.mjs';
import { validateQaReceipt } from '../scripts/check-qa-receipt.mjs';
import { generateManifest, json, loadRelease, MANIFEST, planUpgrade } from '../scripts/workboard-adopter.mjs';
import { git, ORIGIN } from '../scripts/workboard-channel.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const NAME = 'create-ticket';
const FORM = '.github/ISSUE_TEMPLATE/workboard-brief.md';

function put(dir, path, text) {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
}
// Core as a release would ship it, so a skill outside the managed files is missing here.
function release(t) {
  const home = mkdtempSync(join(tmpdir(), 'create ticket '));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const core = join(home, 'core');
  execFileSync('git', ['init', '-q', core]);
  for (const { path } of generateManifest(root).files) {
    mkdirSync(dirname(join(core, path)), { recursive: true });
    copyFileSync(join(root, path), join(core, path));
  }
  put(core, MANIFEST, json(generateManifest(core)));
  git(core, 'add', '.');
  git(core, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.com', 'commit', '-qm', 'test: disposable release');
  return { home, core, commit: git(core, 'rev-parse', 'HEAD').trim() };
}
function fullBoard({ home, core, commit }) {
  const repo = join(home, 'full');
  execFileSync('git', ['init', '-q', repo]);
  const plan = planUpgrade({ repo, release: loadRelease(core, commit) });
  assert.deepEqual(plan.blockers, []);
  execFileSync('git', ['-C', repo, 'apply'], { input: plan.patch });
  const read = path => existsSync(join(repo, path)) ? readFileSync(join(repo, path), 'utf8') : null;
  return { read, entries: ['README.md', 'docs/intake-guide.md'], links: relativeLinks };
}
function starterBoard({ core, commit }) {
  const files = starterFiles(core, commit, 'operator/garden-board');
  const pinned = `${ORIGIN}/blob/${commit}/`;
  return {
    files,
    entries: ['README.md'],
    read: path => files[path] ?? null,
    links: (path, text) => path in files
      ? [...text.matchAll(/\]\(([^)\s]+)\)/g)].filter(([, url]) => url.startsWith(pinned)).map(([, url]) => url.slice(pinned.length))
      : relativeLinks(path, text),
    pinned: path => {
      try { return git(core, 'show', `${commit}:${path}`); } catch { return null; }
    },
  };
}
function relativeLinks(path, text) {
  return [...text.matchAll(/\]\(([^)\s]+)\)/g)].map(([, target]) => target)
    .filter(target => !/^(?:[a-z]+:|#)/.test(target))
    .map(target => {
      const [file, anchor] = target.split('#');
      return posix.join(posix.dirname(path), file) + (anchor ? `#${anchor}` : '');
    });
}
function skillName(text) {
  return /^---\n([\s\S]*?)\n---\n/.exec(text ?? '')?.[1].match(/^name: (.+)$/m)?.[1];
}
function findSkill(board, entry) {
  const core = board.pinned ?? board.read;
  const found = board.links(entry, board.read(entry)).filter(path => path.endsWith('/SKILL.md') && skillName(core(path)) === NAME);
  assert.equal(new Set(found).size, 1, `${entry} must link straight to one ${NAME} skill that its board can read`);
  return found[0];
}
function headingAnchors(text) {
  return [...text.matchAll(/^#{1,6} (.+)$/gm)]
    .map(([, heading]) => heading.toLowerCase().replace(/[^a-z0-9 -]/g, '').replaceAll(' ', '-'));
}
const visible = text => text.replace(/<!--[\s\S]*?-->/g, '');
function parseBrief(text) {
  const [head, ...sections] = visible(text).replace(/^---\n[\s\S]*?\n---\n/, '').split(/^## /m);
  return new Map([
    ...[...head.matchAll(/^([A-Z][A-Za-z ]*): (.+)$/gm)].map(([, name, value]) => [name, value]),
    ...sections.map(section => {
      const at = section.indexOf('\n');
      return [section.slice(0, at), section.slice(at).trim()];
    }),
  ]);
}
function workedDrafts(examples) {
  return [...examples.matchAll(/^The operator says: “([\s\S]*?)”\n([\s\S]*?)^````text\n([\s\S]*?)^````$/gm)]
    .map(([, request, found, text]) => ({ request, found, text, brief: parseBrief(text) }));
}

test('fresh full and starter boards lead an agent to the skill and every file it needs', t => {
  const fixture = release(t);
  const starter = starterBoard(fixture);
  for (const board of [fullBoard(fixture), starter]) {
    const paths = board.entries.map(entry => findSkill(board, entry));
    assert.equal(new Set(paths).size, 1);
    const read = board.pinned ?? board.read;
    const seen = new Set();
    for (const page of [paths[0], posix.join(posix.dirname(paths[0]), 'examples.md')]) {
      for (const link of relativeLinks(page, read(page))) {
        const [path, anchor] = link.split('#');
        assert.ok(read(path) !== null, `${page} links a file its board cannot read: ${path}`);
        if (anchor) assert.ok(headingAnchors(read(path)).includes(anchor), `${page} links a missing heading: ${link}`);
        seen.add(path);
      }
    }
    for (const needed of ['templates/issue-brief.md', 'docs/intake-guide.md', 'docs/workboard-workflow.md']) {
      assert.ok(seen.has(needed), `the skill must send the agent to ${needed}`);
    }
  }
  // An agent on a starter board loads AGENTS.md first; only README.md links Core at the board's pin.
  const pointer = starter.files['AGENTS.md'].split(/^- /m).filter(item => item.includes(`\`${NAME}\``));
  assert.equal(pointer.length, 1);
  assert.match(pointer[0], /`README\.md`/);
  // A board pinned before the skill existed has no such link, so these pages carry a direct one.
  for (const page of ['docs/agent-setup.md', 'docs/CHANGELOG.md']) {
    const direct = [...readFileSync(join(root, page), 'utf8').matchAll(/\]\(([^)\s]+\/SKILL\.md)\)/g)]
      .map(([, url]) => url).filter(url => url.startsWith(`${ORIGIN}/blob/main/`)).map(url => url.slice(`${ORIGIN}/blob/main/`.length));
    assert.deepEqual(direct, [findSkill(starter, 'README.md')], `${page} must give the skill's own link`);
  }
});

test('the worked ship and scout drafts fill the nine-field form installed on each board', t => {
  const fixture = release(t);
  const full = fullBoard(fixture);
  const examples = full.read('docs/skills/create-ticket/examples.md');
  const required = [...full.read('docs/intake-guide.md').matchAll(/^- \*\*`([^`]+)`:\*\*/gm)].map(([, name]) => name);
  assert.equal(required.length, 9);
  const drafts = workedDrafts(examples);
  assert.deepEqual(drafts.map(({ brief }) => brief.get('Kind')), ['`ship`', '`scout`']);

  for (const form of [full.read('templates/issue-brief.md'), starterBoard(fixture).read(FORM)]) {
    const fields = parseBrief(form);
    assert.deepEqual([...fields.keys()], required);
    const standing = [fields.get('Authority').split('\n\n')[0], fields.get('Limits')];
    for (const { brief } of drafts) {
      assert.deepEqual([...brief.keys()], required);
      assert.ok(brief.get('Authority').startsWith(standing[0]), 'a draft keeps the form’s teammate-agent line');
      assert.ok(brief.get('Limits').startsWith(standing[1]), 'a draft keeps the form’s standing limits');
      for (const name of required) assert.notEqual(brief.get(name), fields.get(name), `${name} must state this job’s own facts`);
    }
  }

  for (const { request, text, brief } of drafts) {
    assert.match(brief.get('Target'), /^`https:\/\/github\.com\/[\w.-]+\/[\w.-]+` \(base branch: `[\w./-]+`\)$/);
    assert.doesNotMatch(text, /(?:^|\s)#\d+/m, 'a bare issue number points at the wrong repository');
    const pending = [...text.matchAll(/<[^>]+>/g)].map(([value]) => value);
    assert.deepEqual(pending, brief.get('Kind') === '`ship`' ? ['<full 40-char head SHA>', '<verifier identity>'] : []);
    // The operator's named files, branches and numbers are exact limits, not suggestions.
    const exact = [...request.matchAll(/`([^`]+)`|\b(\d+ \w+)/g)].map(match => match[1] ?? match[2]);
    assert.ok(exact.length > 0);
    for (const value of exact) assert.ok(text.includes(value), `the draft lost the operator's own detail: ${value}`);
  }

  const [ship, scout] = drafts.map(({ brief }) => brief);
  // docs/workboard-workflow.md: project issues hold the scope and the board's brief links them.
  const sources = [...drafts[0].found.matchAll(/https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+/g)].map(([url]) => url);
  assert.equal(sources.length, 1);
  assert.ok(ship.get('Job').includes(sources[0]), 'the draft must link the project issue it came from');
  assert.equal(ship.get('Merger'), '`operator`');
  const head = 'c2b39e715d0f285dfd13e94bd46d10c4459362a7';
  const receipt = /```text\n([\s\S]*?)```/.exec(ship.get('Job'))[1]
    .replace('<full 40-char head SHA>', head).replace('<verifier identity>', 'second reader');
  assert.deepEqual(validateQaReceipt({ text: receipt, expectedHead: head, author: 'builder', expectedVerdict: 'PASS' }).errors, []);
  assert.equal(scout.get('Merger'), '`NONE`');
  assert.doesNotMatch(scout.get('Job') + scout.get('Receipt'), /NON-AUTHOR QA|pull request/i, 'a scout opens no pull request to review');
});

test('every hold in the skill has one worked answer that asks for a decision and drafts nothing', () => {
  const skill = readFileSync(join(root, 'docs/skills/create-ticket/SKILL.md'), 'utf8');
  const examples = readFileSync(join(root, 'docs/skills/create-ticket/examples.md'), 'utf8');
  const holds = [...skill.matchAll(/^\| `([^`]+)` \| (.+?) \| (.+?) \|$/gm)].map(([, name]) => name);
  assert.deepEqual([...holds].sort(), ['changed scope', 'duplicate', 'label alone', 'lookup unavailable', 'missing authority', 'overlap', 'unclear result', 'unclear target']);
  const answers = examples.split(/^## Holds$/m)[1].split(/^### .+$/m).slice(1).map(section => {
    assert.doesNotMatch(section, /^(?:BRIEF ID|Kind|Target|Merger):/m, 'a hold must not offer a brief');
    const blocks = [...section.matchAll(/^```text\n([\s\S]*?)^```$/gm)];
    assert.equal(blocks.length, 1);
    const answer = /^HOLD: (.+)\nFound: (.+)\nNeeded: (.+)\n$/.exec(blocks[0][1]);
    assert.ok(answer, `a hold uses the skill's three lines: ${blocks[0][1]}`);
    const [, name, found, needed] = answer;
    assert.match(found, /https:\/\/github\.com\/[\w.-]+\/[\w.-]+/, `${name} must link what the agent found`);
    assert.match(needed, /^[^?]+\?$/, `${name} must ask one question`);
    return name;
  });
  assert.deepEqual(answers.sort(), [...holds].sort());
});
