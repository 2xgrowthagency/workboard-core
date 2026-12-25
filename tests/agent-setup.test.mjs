#!/usr/bin/env node

// Intent: a person points their agent at public Core and says "I want to set
// this up"; the agent reaches docs/agent-setup.md and builds a private board
// from templates/board at a pinned commit. These checks keep the entry points,
// the guide and the board templates consistent, because an agent follows the
// guide literally and would otherwise write unreplaced tokens or a template
// GitHub does not list.

import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = relativePath => readFileSync(join(root, relativePath), 'utf8');
const guidePath = 'docs/agent-setup.md';
const guide = read(guidePath);

function linkTargets(relativePath) {
  const base = dirname(relativePath);
  return [...read(relativePath).matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)]
    .map(match => match[1])
    .filter(target => !/^[a-z]+:/.test(target))
    .map(target => normalize(join(base, target)));
}

function frontMatter(text) {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
  assert.ok(match, 'issue template must start with YAML front matter');
  const fields = Object.fromEntries(match[1].split('\n').map(line => {
    const at = line.indexOf(':');
    return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
  }));
  return { fields, body: text.slice(match[0].length) };
}

test('every entry point an agent reads first links to the agent setup guide', () => {
  const entries = ['README.md', 'docs/team-onboarding.md', 'docs/team-setup-prompt.md'];
  // A full clone retains Core's channel index even after the operator replaces AGENTS.md.
  if (read('AGENTS.md').startsWith('# Workboard Core project instructions')) entries.push('AGENTS.md');
  for (const entry of entries) {
    assert.ok(linkTargets(entry).includes(guidePath), `${entry} must link to ${guidePath}`);
  }
  assert.ok(existsSync(join(root, guidePath)));
});

test('board files named by the guide exist and use only the tokens it tells agents to replace', () => {
  const sources = [...guide.matchAll(/\| `[^`]+` \| `(templates\/board\/[^`]+)` \|/g)].map(match => match[1]);
  const shipped = readdirSync(join(root, 'templates/board')).map(name => `templates/board/${name}`).sort();
  assert.deepEqual([...sources].sort(), shipped, 'guide table and templates/board must list the same files');

  const rule = /Replace every ([\s\S]*?)Change nothing else/.exec(guide);
  assert.ok(rule, 'guide must state the replacement rule');
  const replacements = Object.fromEntries(
    [...rule[1].matchAll(/`\{\{([A-Z_]+)\}\}`/g)].map(([, token]) => [token, `value-for-${token}`]),
  );
  assert.deepEqual(Object.keys(replacements).sort(), ['BOARD_NAME', 'BOARD_OWNER', 'CORE_COMMIT']);

  for (const source of sources) {
    const rendered = read(source).replace(/\{\{([A-Z_]+)\}\}/g, (token, name) => replacements[name] ?? token);
    assert.doesNotMatch(rendered, /\{\{/, `${source} has a token the guide does not replace`);
  }
});

test('the board README carries the pin line the guide reads back on a retry', () => {
  const rendered = read('templates/board/README.md').replaceAll('{{CORE_COMMIT}}', 'c2b39e715d0f285dfd13e94bd46d10c4459362a7');
  assert.match(rendered, /^Workboard Core commit: `c2b39e715d0f285dfd13e94bd46d10c4459362a7`$/m);
  assert.ok(guide.includes('``Workboard Core commit: `<40 hex>` ``'));
});

test('the board issue template is the Core brief template under the name the guide verifies', () => {
  const { fields, body } = frontMatter(read('templates/board/workboard-brief.md'));
  assert.equal(body, read('templates/issue-brief.md'), 'issue template body must equal templates/issue-brief.md');
  assert.ok(fields.name && fields.about, 'GitHub lists an issue template only when it has name and about');
  assert.ok(guide.includes(`The output includes \`${fields.name}\`.`), 'guide must verify the template by its front-matter name');
});
