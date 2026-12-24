# Workboard Core (minimal root)

Node.js 22. Validate with:

```sh
node --test tests/*.test.mjs
node scripts/check-workboard-capabilities.mjs --repo "$PWD"
```

Agents setting up a private board: fix failing `tests/agent-setup.test.mjs` using
`docs/agent-setup.md` and `templates/board/`.