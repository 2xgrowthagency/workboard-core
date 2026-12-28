// Running Core's tests must never ask whoever runs them for their signing key,
// while a test can still sign on purpose with a key it names itself.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const isolation = new URL('./helpers/git-isolation.mjs', import.meta.url).href;

for (const source of ['home settings', 'system settings', 'environment entries', 'git -c settings']) {
  test(`fixtures ignore automatic signing from ${source} and can still sign on purpose`, t => {
    const home = mkdtempSync(join(tmpdir(), 'git isolation '));
    t.after(() => rmSync(home, { recursive: true, force: true }));
    const signer = join(home, 'signer'); const calls = join(home, 'calls'); const repo = join(home, 'repo');
    writeFileSync(signer, `#!/bin/sh\necho called >> "${calls}"\nexit 1\n`, { mode: 0o755 });
    const settings = [['commit.gpgSign', 'true'], ['tag.gpgSign', 'true'], ['tag.forceSignAnnotated', 'true'],
      ['push.gpgSign', 'true'], ['gpg.program', signer], ['user.signingKey', 'placeholder'],
      ['safe.directory', '/mounted/checkout']];
    const env = { PATH: process.env.PATH, HOME: home, GIT_CONFIG_NOSYSTEM: '1' };
    const git = (args, isolated = true) => {
      const code = `${isolated ? `await import(${JSON.stringify(isolation)});` : ''}
        const { spawnSync } = await import('node:child_process');
        process.exit(spawnSync('git', ${JSON.stringify(args)}, { stdio: 'inherit' }).status);`;
      return spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: repo, encoding: 'utf8', env });
    };
    const works = (...args) => { const r = git(args); assert.equal(r.status, 0, r.stderr); };
    mkdirSync(repo);
    works('init', '-q'); works('init', '-q', '--bare', '../remote.git');
    works('config', 'user.name', 'Fixture'); works('config', 'user.email', 'fixture@example.com');

    const file = join(home, source === 'home settings' ? '.gitconfig' : 'system');
    if (source === 'environment entries') {
      env.GIT_CONFIG_COUNT = String(settings.length);
      settings.forEach(([key, value], i) => Object.assign(env, { [`GIT_CONFIG_KEY_${i}`]: key, [`GIT_CONFIG_VALUE_${i}`]: value }));
    } else if (source === 'git -c settings') {
      env.GIT_CONFIG_PARAMETERS = settings.map(([key, value]) => `'${key}'='${value}'`).join(' ');
    } else {
      for (const [key, value] of settings) works('config', '--file', file, key, value);
      if (source === 'system settings') { env.GIT_CONFIG_SYSTEM = file; delete env.GIT_CONFIG_NOSYSTEM; }
    }

    const commit = ['commit', '-q', '--allow-empty', '-m', 'fixture'];
    assert.notEqual(git(commit, false).status, 0);
    assert.equal(readFileSync(calls, 'utf8'), 'called\n', 'these settings must sign without the isolation');
    rmSync(calls);

    works(...commit); works('tag', '-a', 'v1', '-m', 'fixture'); works('push', '-q', '../remote.git', 'HEAD:refs/heads/main');
    assert.equal(existsSync(calls), false, 'a fixture reached the personal signing program');
    assert.equal(git(['config', 'gpg.program']).stdout, '', 'a test that signs would use the personal program');
    if (source === 'environment entries') assert.equal(git(['config', 'safe.directory']).stdout.trim(), '/mounted/checkout');

    assert.notEqual(git(['-c', 'commit.gpgSign=true', '-c', `gpg.program=${signer}`, ...commit]).status, 0);
    assert.equal(readFileSync(calls, 'utf8'), 'called\n', 'a test must still be able to sign on purpose');
  });
}
