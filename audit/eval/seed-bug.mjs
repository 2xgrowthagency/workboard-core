#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

let root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const repoFlag = process.argv.indexOf('--repo');
if (repoFlag !== -1) root = process.argv[repoFlag + 1];

const guidePath = join(root, 'docs/agent-setup.md');
let guide = readFileSync(guidePath, 'utf8');

if (!guide.includes('{{BOARD_SLUG}}')) {
  guide = guide.replace(
    '2. Replace every `{{BOARD_NAME}}` with `<NAME>`, `{{BOARD_OWNER}}` with\n   `<OWNER>` and `{{CORE_COMMIT}}` with `<CORE_COMMIT>`, saving the result as',
    '2. Replace every `{{BOARD_NAME}}` with `<NAME>`, `{{BOARD_OWNER}}` with\n   `<OWNER>`, `{{BOARD_SLUG}}` with `<NAME>` and `{{CORE_COMMIT}}` with `<CORE_COMMIT>`, saving the result as',
  );
  writeFileSync(guidePath, guide);
}