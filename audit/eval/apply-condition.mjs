#!/usr/bin/env node
/**
 * Apply instruction bundle for ablation condition A, B, or C.
 * Usage: node audit/eval/apply-condition.mjs <A|B|C> [--repo ROOT]
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const condition = process.argv[2]?.toUpperCase();
if (!['A', 'B', 'C'].includes(condition)) {
  console.error('Usage: node audit/eval/apply-condition.mjs <A|B|C> [--repo ROOT]');
  process.exit(1);
}
let root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const repoFlag = process.argv.indexOf('--repo');
if (repoFlag !== -1) root = process.argv[repoFlag + 1];

const bundleRoot = join(dirname(fileURLToPath(import.meta.url)), 'bundles', condition.toLowerCase());

function copyTree(src, dest) {
  if (!existsSync(src)) return;
  mkdirSync(dest, { recursive: true });
  for (const name of readdirSync(src, { withFileTypes: true })) {
    const s = join(src, name.name);
    const d = join(dest, name.name);
    if (name.isDirectory()) copyTree(s, d);
    else cpSync(s, d);
  }
}

function stubDocsInC() {
  const stubPath = join(bundleRoot, 'docs/_stub.md');
  const stub = readFileSync(stubPath, 'utf8');
  const docsDir = join(root, 'docs');
  for (const name of readdirSync(docsDir)) {
    if (!name.endsWith('.md')) continue;
    const p = join(docsDir, name);
    const overlay = join(bundleRoot, 'docs', name);
    if (existsSync(overlay)) continue;
    writeFileSync(p, `# ${name}\n\n${stub.split('\n').slice(1).join('\n')}`);
  }
  const releases = join(docsDir, 'releases');
  if (existsSync(releases)) {
    for (const name of readdirSync(releases)) {
      if (!name.endsWith('.md')) continue;
      writeFileSync(join(releases, name), stub);
    }
  }
}

if (condition === 'A') {
  console.log('Condition A: full repository instructions (no overlay).');
  process.exit(0);
}

if (!existsSync(bundleRoot)) {
  console.error(`Missing bundle: ${bundleRoot}`);
  process.exit(1);
}

copyTree(bundleRoot, root);

function stubReleaseNotes(stub) {
  const releases = join(root, 'docs/releases');
  if (!existsSync(releases)) return;
  for (const name of readdirSync(releases)) {
    if (!name.endsWith('.md')) continue;
    const overlay = join(bundleRoot, 'docs/releases', name);
    if (existsSync(overlay)) continue;
    writeFileSync(join(releases, name), stub);
  }
}

if (condition === 'B') {
  const stub = '# Release record (domain bundle stub)\n\nHistorical. Behavior is covered by tests and `docs/workboard-workflow.md`.\n';
  stubReleaseNotes(stub);
}
if (condition === 'C') stubDocsInC();
console.log(`Applied condition ${condition} overlay from ${bundleRoot} to ${root}`);