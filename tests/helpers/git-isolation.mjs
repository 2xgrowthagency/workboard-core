import { devNull } from 'node:os';

// Every test file that runs Git imports this, so that fixtures never reach the
// signing key, signing program, settings or repositories of whoever runs the
// tests. A test that signs on purpose names its own throwaway key with git -c.
const { env } = process;
const trusted = [];
for (let i = 0; i < Number(env.GIT_CONFIG_COUNT ?? 0); i++) {
  // A container may need this one setting to read a checkout another user owns.
  if (env[`GIT_CONFIG_KEY_${i}`]?.toLowerCase() === 'safe.directory') trusted.push(env[`GIT_CONFIG_VALUE_${i}`]);
}
// Git adds variables over time, and many name a file, template or repository to
// use instead of the fixture's own, so none is inherited.
for (const key of Object.keys(env)) if (key.startsWith('GIT_')) delete env[key];
// Without a home folder, no version of Git finds personal settings. Setting
// GIT_CONFIG_GLOBAL instead would work only from Git 2.32.
delete env.XDG_CONFIG_HOME;
Object.assign(env, { HOME: devNull, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_COUNT: String(trusted.length) });
trusted.forEach((directory, i) => Object.assign(env, { [`GIT_CONFIG_KEY_${i}`]: 'safe.directory', [`GIT_CONFIG_VALUE_${i}`]: directory }));
