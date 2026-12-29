# Team Setup Prompt

This doc is for humans pointing an agent at it during team onboarding (agent-facing).

Say this to your agent, with this repository's link:

> I want to set this up.

Agent: follow [docs/agent-setup.md](agent-setup.md). Ask only what to name the
workboard, create it as a private repository with Issues, the `ready` label,
the Workboard brief issue template, `AGENTS.md` and the Core pin, read it back,
and return its link and shared check status. Install no CI, webhooks, relays or automatic dispatch.

## Optional webhook relay

Only when the operator asks for it after the board exists: help them create a
webhook relay task in their relay tool (for example, T3) to get its relay URL
and secret. Confirm the recipient and the events and data it receives, then
either ask for explicit approval before registering the webhook on GitHub or
give them the URL and secret to paste under Settings > Webhooks. Then stop: do
not configure the relay tool further and do not add any Second Mates.
