# {{BOARD_NAME}}

Private Workboard board owned by `{{BOARD_OWNER}}`. Each GitHub issue here is
one brief: a bounded job with its authority, limits and the receipt it must
post back.

## Start a brief

Check the Core pin section and `AGENTS.md` first. A teammate agent’s job is
only a proposal, even when `ready`. The receiving operator must directly accept
the original or revised scope before posting or starting. Review privately;
decline or leave pending without acting. By default, decide in direct private
conversation with the agent, never by relay or issue comment. One acceptance
lets the agreed work start after the usual checks. It does not authorize posts,
lift holds or grant merge permission.

| Teammate agent’s proposal | Receiving operator’s decision |
| --- | --- |
| Trusted sender, assigned or ready | Review privately; no posts or starts. |
| Pending, silence or edits only | Wait for direct acceptance of the final job. |
| Declined | Stop without closing; ignore a replay. |
| Changed scope or revoked consent | Stop for fresh acceptance. |
| Accepted scope still current | Recheck posting and starting permissions separately. |

To have an agent write a brief, ask it to “create a ticket”. It follows the
[create-ticket skill](https://github.com/2xgrowthagency/workboard-core/blob/{{CORE_COMMIT}}/docs/skills/create-ticket/SKILL.md)
and gives you a draft, or the decision that is missing. It files nothing on its own.

For an authorized new brief:

1. Open a new issue and choose **Workboard brief**.
2. Fill in Authority, Job, Limits and Receipt. Link target repositories,
   issues and pull requests by full URL.
3. Add the `ready` label when ready for pickup. For the operator’s own
   verified brief, proceed after the usual checks without another approval.

## Workboard Core pin

This pin identifies only the three original starter files, not installed tools
or current rules. Follow published stable-v2 by default at each brief, handoff,
verification and merge. [Check on GitHub](https://github.com/2xgrowthagency/workboard-core/blob/main/channels/current.md)
before acting. If the page is missing or the release cannot be verified, draft only.

Workboard Core commit: `{{CORE_COMMIT}}`

Source: https://github.com/2xgrowthagency/workboard-core/tree/{{CORE_COMMIT}}

Change the pin only through a reviewed change on this board.

## Not installed

Setup added no CI, webhooks, scheduled jobs, automatic dispatch or third-party
integrations. Add any of them only through a reviewed change the board's owner
approves. Optional integrations are listed in
https://github.com/2xgrowthagency/workboard-core/blob/{{CORE_COMMIT}}/docs/agent-setup.md#optional-integrations.
