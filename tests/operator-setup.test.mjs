import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('Core #85: both onboarding routes lead to blank tool and exclusion tables', () => {
  const form = new URL('../templates/local-operator-setup.md', import.meta.url);
  const tables = new Map([
    ['Tools and Subscriptions', ['Service or tool', 'Purpose', 'Signed in on (private inventory labels only)', 'Last checked']],
    ['Left Out on Purpose', ['Missing or disconnected', 'Why', 'What an agent must not do']],
  ]);
  for (const guide of ['new-workboard-initialization', 'team-onboarding']) {
    const url = new URL(`../docs/${guide}.md`, import.meta.url);
    const text = readFileSync(url, 'utf8');
    const link = text.match(/\]\(([^)]+local-operator-setup\.md)\)/);
    assert.ok(link, guide);
    assert.equal(new URL(link[1], url).href, form.href);
    for (const heading of tables.keys()) assert.ok(text.includes(heading), `${guide}: ${heading}`);
  }

  const sections = readFileSync(form, 'utf8').split(/^## /m);
  for (const [heading, columns] of tables) {
    const matches = sections.filter(section => section.startsWith(`${heading}\n`));
    assert.equal(matches.length, 1, heading);
    if (heading === 'Tools and Subscriptions') {
      assert.match(matches[0], /Leave out account names, emails, prices, usage and keys/);
    }
    const rows = matches[0].split('\n').filter(line => line.startsWith('|'))
      .map(line => line.split('|').slice(1, -1).map(cell => cell.trim()));
    assert.equal(rows.length, 3);
    assert.deepEqual(rows[0], columns);
    assert.equal(rows[1].length, columns.length);
    assert.equal(rows[2].length, columns.length);
    for (const cell of rows[2]) assert.match(cell, /^`<[A-Z_]+>`$/);
  }
});
