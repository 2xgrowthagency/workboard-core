import { devNull } from 'node:os';

// Every test file that runs Git imports this, so that fixtures never reach the
// signing key or signing program of whoever runs the tests. A test that signs on
// purpose names its own throwaway key with git -c.
const { env } = process;
Object.assign(env, { GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1' });
delete env.GIT_CONFIG_PARAMETERS;
const trusted = [];
for (let i = 0; i < Number(env.GIT_CONFIG_COUNT ?? 0); i++) {
  // A container may need this one setting to read a checkout another user owns.
  if (env[`GIT_CONFIG_KEY_${i}`]?.toLowerCase() === 'safe.directory') trusted.push(env[`GIT_CONFIG_VALUE_${i}`]);
}
trusted.forEach((directory, i) => Object.assign(env, { [`GIT_CONFIG_KEY_${i}`]: 'safe.directory', [`GIT_CONFIG_VALUE_${i}`]: directory }));
env.GIT_CONFIG_COUNT = String(trusted.length);
