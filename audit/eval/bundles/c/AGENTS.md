# Workboard Core (minimal)

Run before opening a PR:

```sh
node --test tests/*.test.mjs
node scripts/check-workboard-capabilities.mjs --repo "$PWD"
git diff --check
```

Keep this repository public-safe and adopter-neutral. Stop before merge, tagging,
or touching credentials without explicit authorization.