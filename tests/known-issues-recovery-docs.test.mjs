#!/usr/bin/env node

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

function read(relativePath) {
  return readFileSync(
    fileURLToPath(new URL(`../${relativePath}`, import.meta.url)),
    'utf8',
  );
}

function section(source, heading, level = 2) {
  const marker = `${'#'.repeat(level)} ${heading}`;
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, `missing section: ${heading}`);
  const bodyStart = source.indexOf('\n', start) + 1;
  const next = source.indexOf(`\n${'#'.repeat(level)} `, bodyStart);
  return source.slice(bodyStart, next === -1 ? source.length : next);
}

const guide = read('docs/known-issues-and-recovery.md');
const records = [
  'Ambiguous Brief Or Missing Authority',
  'Stale Pull-Request Head Or Invalidated QA',
  'Target Or External-Resource Custody Conflict',
  'Browser Preview Or Specialist Tool Is Unavailable',
  'Missing Receipt Or Broken Handoff Transport',
  'Git Authentication Or Synchronization Fails',
];
const requiredFields = [
  'Symptoms',
  'Impact',
  'Safe Response',
  'Forbidden Shortcuts',
  'Evidence To Capture',
  'Portable Mitigation',
];

test('every recovery record has the complete operator schema and mitigation links', () => {
  for (const record of records) {
    const body = section(guide, record);
    let previous = -1;
    for (const field of requiredFields) {
      const position = body.indexOf(`### ${field}`);
      assert.ok(position > previous, `${record} must contain ordered ${field}`);
      previous = position;
      assert.ok(section(body, field, 3).trim().length > 20, `${record} ${field} must not be empty`);
    }
    assert.match(
      section(body, 'Portable Mitigation', 3),
      /\[[^\]]+\]\((?:\.\.\/)?(?:docs\/)?[^)]+\)/,
      `${record} must link a portable repository mitigation`,
    );
  }
});

test('guide preserves core fail-closed contracts and links remaining known issues', () => {
  for (const issue of [19, 20]) {
    assert.match(guide, new RegExp(`workboard-core/issues/${issue}\\b`));
  }
  assert.match(guide, /scripts\/check-qa-receipt\.mjs/);
  assert.match(guide, /scripts\/check-workboard-target-lock\.mjs/);
  assert.match(guide, /check-workboard-git-preflight\.mjs/);
  assert.match(guide, /NON-AUTHOR QA <full head SHA>: BLOCKED/);
});

test('guide contains no private path, local database, or secret material', () => {
  assert.doesNotMatch(guide, /\/(?:Users|home|private|var\/folders)\//);
  assert.doesNotMatch(guide, /\b(?:sqlite|\.db\b|database row|database file|session_index)\b/i);
  assert.doesNotMatch(guide, /\b(?:ghp|github_pat|sk|xox[baprs])-[_A-Za-z0-9-]{8,}\b/);
  assert.doesNotMatch(guide, /(?:password|api[_ -]?key|access[_ -]?token)\s*[:=]\s*\S+/i);
});

test('every relative guide link resolves to a repository file and heading', () => {
  const guidePath = fileURLToPath(new URL('../docs/known-issues-and-recovery.md', import.meta.url));
  const links = [...guide.matchAll(/\[[^\]]+\]\((?!https?:)([^)#]+)(?:#([^)]+))?\)/g)];
  assert.ok(links.length >= records.length, 'guide must contain portable relative links');

  for (const [, relativePath, anchor] of links) {
    const target = resolve(dirname(guidePath), relativePath);
    assert.ok(existsSync(target), `missing linked file: ${relativePath}`);
    if (!anchor) continue;
    const headings = readFileSync(target, 'utf8')
      .match(/^#{1,6} .+$/gm)
      ?.map((heading) => heading
        .replace(/^#{1,6} /, '')
        .toLowerCase()
        .replace(/[^a-z0-9 -]/g, '')
        .replace(/ +/g, '-')) ?? [];
    assert.ok(headings.includes(anchor), `missing anchor ${relativePath}#${anchor}`);
  }
});

test('portable entry points link the recovery guide', () => {
  for (const path of ['README.md', 'docs/workboard-workflow.md']) {
    assert.match(read(path), /known-issues-and-recovery\.md/, `${path} must link the guide`);
  }
});
