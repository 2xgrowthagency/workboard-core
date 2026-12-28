// Running Core's tests must never ask whoever runs them for their signing key or
// change their files, while a test can still sign on purpose with its own key.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import './helpers/git-isolation.mjs';

const isolation = new URL('./helpers/git-isolation.mjs', import.meta.url).href;
const identity = [['config', 'user.name', 'Fixture'], ['config', 'user.email', 'fixture@example.com']];
const commit = ['commit', '-q', '--allow-empty', '-m', 'fixture'];

function folder(t) {
  const home = mkdtempSync(join(tmpdir(), 'git isolation '));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  for (const name of ['plain', 'repo', 'personal', 'bin']) mkdirSync(join(home, name));
  return home;
}
// Runs Git commands from one child process, as a test file does after importing
// the isolation, and stops at the first that fails.
function git(env, cwd, commands, isolated = true) {
  const code = `${isolated ? `await import(${JSON.stringify(isolation)});` : ''}
    const { spawnSync } = await import('node:child_process');
    for (const args of ${JSON.stringify(commands)}) {
      const { status } = spawnSync('git', args, { stdio: 'inherit' });
      if (status !== 0) process.exit(status ?? 1);
    }`;
  return spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd, encoding: 'utf8', env });
}
function works(...run) {
  const result = git(...run);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

// Each source hands Git one settings file, or the same settings as pairs.
const sources = {
  'home settings': ({ home, file }) => { writeFileSync(join(home, '.gitconfig'), file); },
  'system settings': ({ home, file, env }) => {
    env.SYSTEM_SETTINGS = join(home, 'system'); writeFileSync(env.SYSTEM_SETTINGS, file); delete env.GIT_CONFIG_NOSYSTEM;
    standInGit(home, env, 'export GIT_CONFIG_SYSTEM="$SYSTEM_SETTINGS"');
  },
  'environment entries': ({ settings, env }) => {
    env.GIT_CONFIG_COUNT = String(settings.length);
    settings.forEach(([key, value], i) => Object.assign(env, { [`GIT_CONFIG_KEY_${i}`]: key, [`GIT_CONFIG_VALUE_${i}`]: value }));
  },
  'git -c settings': ({ settings, env }) => { env.GIT_CONFIG_PARAMETERS = settings.map(([key, value]) => `'${key}=${value}'`).join(' '); },
  'a repository template': ({ home, file, env }) => {
    mkdirSync(join(home, 'template')); writeFileSync(join(home, 'template/config'), file); env.GIT_TEMPLATE_DIR = join(home, 'template');
  },
  'home settings in Git before 2.32': ({ home, file, env }) => { writeFileSync(join(home, '.gitconfig'), file); standInGit(home, env, older); },
  'XDG settings in Git before 2.32': ({ home, file, env }) => {
    mkdirSync(join(home, 'xdg/git'), { recursive: true }); writeFileSync(join(home, 'xdg/git/config'), file);
    env.XDG_CONFIG_HOME = join(home, 'xdg'); standInGit(home, env, older);
  },
};
// Git before 2.32 knows neither variable, so the current Git runs without them.
const older = 'unset GIT_CONFIG_GLOBAL GIT_CONFIG_COUNT';
// Runs the real Git with one change that a test cannot make to the computer.
function standInGit(home, env, change) {
  mkdirSync(join(home, 'stand-in'));
  writeFileSync(join(home, 'stand-in/git'), `#!/bin/sh\n${change}\nPATH="$REAL_PATH" exec git "$@"\n`, { mode: 0o755 });
  env.REAL_PATH = env.PATH; env.PATH = `${join(home, 'stand-in')}:${env.PATH}`;
}

const [, major, minor] = spawnSync('git', ['--version'], { encoding: 'utf8' }).stdout.match(/(\d+)\.(\d+)/).map(Number);
const unread = major < 2 || (major === 2 && minor < 32) ? ['system settings', 'environment entries'] : [];
for (const [source, arrange] of Object.entries(sources)) {
  const skip = unread.includes(source) && 'Git before 2.32 does not take settings this way';
  test(`fixtures ignore automatic signing from ${source} and can still sign on purpose`, { skip }, t => {
    const home = folder(t); const repo = join(home, 'repo');
    const calls = join(home, 'calls'); writeFileSync(calls, '');
    writeFileSync(join(home, 'bin/personal-signer'), '#!/bin/sh\necho called >> "$SIGNER_CALLS"\nexit 1\n', { mode: 0o755 });
    const settings = [['commit.gpgSign', 'true'], ['tag.gpgSign', 'true'], ['tag.forceSignAnnotated', 'true'],
      ['push.gpgSign', 'true'], ['gpg.program', 'personal-signer'], ['user.signingKey', 'placeholder'], ['safe.directory', '/mounted/checkout']];
    const file = settings.map(([key, value]) => `[${key.split('.')[0]}]\n\t${key.split('.')[1]} = "${value}"\n`).join('');
    // Scripts and settings take paths from here, as a folder's name may hold shell or Git syntax.
    const env = { PATH: `${join(home, 'bin')}:${process.env.PATH}`, SIGNER_CALLS: calls, HOME: home, GIT_CONFIG_NOSYSTEM: '1' };
    arrange({ home, settings, file, env });

    assert.notEqual(git(env, join(home, 'plain'), [['init', '-q'], ...identity, commit], false).status, 0);
    assert.equal(readFileSync(calls, 'utf8'), 'called\n', 'these settings must sign without the isolation');
    writeFileSync(calls, '');

    works(env, repo, [['init', '-q'], ...identity, commit, ['tag', '-a', 'v1', '-m', 'fixture'],
      ['init', '-q', '--bare', '../remote.git'], ['push', '-q', '../remote.git', 'HEAD:refs/heads/main']]);
    assert.equal(readFileSync(calls, 'utf8'), '', 'a fixture reached the personal signing program');
    assert.equal(git(env, repo, [['config', 'gpg.program']]).stdout, '', 'a test that signs would use the personal program');
    if (source === 'environment entries') assert.equal(works(env, repo, [['config', 'safe.directory']]), '/mounted/checkout');

    const signed = git(env, repo, [['-c', 'commit.gpgSign=true', '-c', 'gpg.program=personal-signer', ...commit]]);
    assert.notEqual(signed.status, 0, 'a commit signed on purpose must not skip its signer');
    assert.equal(readFileSync(calls, 'utf8'), 'called\n', 'a test must still be able to sign on purpose');
  });
}

function contents(dir) {
  return readdirSync(dir, { recursive: true }).sort().map(path => join(dir, path))
    .map(path => [path, statSync(path).isFile() ? readFileSync(path, 'base64') : null]);
}
for (const [variable, path] of Object.entries({ GIT_CONFIG: 'settings', GIT_DIR: '.git', GIT_COMMON_DIR: '.git',
  GIT_WORK_TREE: '.', GIT_INDEX_FILE: '.git/index', GIT_OBJECT_DIRECTORY: '.git/objects' })) {
  test(`fixtures never write to the personal files that ${variable} names`, t => {
    const home = folder(t); const personal = join(home, 'personal');
    const env = { PATH: process.env.PATH, HOME: home, GIT_CONFIG_NOSYSTEM: '1' };
    writeFileSync(join(personal, 'settings'), '# personal\n');
    works(env, personal, [['init', '-q'], ...identity, ['add', '.'], commit, ['init', '-q', '../plain']]);
    const before = contents(personal);
    env[variable] = join(personal, path);
    const fixture = [['init', '-q'], ...identity, ['add', '-A'], commit, ['rm', '-rq', '.']];

    writeFileSync(join(home, 'repo/file'), 'fixture\n');
    works(env, join(home, 'repo'), fixture);
    assert.deepEqual(contents(personal), before);

    writeFileSync(join(home, 'plain/file'), 'fixture\n');
    git(env, join(home, 'plain'), fixture.slice(1), false);
    assert.notDeepEqual(contents(personal), before, 'this variable must redirect writes without the isolation');
  });
}
