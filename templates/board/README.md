# {{BOARD_NAME}}

Private Workboard board owned by `{{BOARD_OWNER}}`. Each GitHub issue here is
one brief: a bounded job with its authority, limits and the receipt it must
post back.

## Start a brief

1. Open a new issue and choose **Workboard brief**.
2. Fill in Authority, Job, Limits and Receipt. Link target repositories,
   issues and pull requests by full URL.
3. Add the `ready` label when the brief is ready for someone to pick up.

## Workboard Core pin

This board follows Workboard Core at one fixed commit:

Workboard Core commit: `{{CORE_COMMIT}}`

Source: https://github.com/2xgrowthagency/workboard-core/tree/{{CORE_COMMIT}}

Change the pin only through a reviewed change on this board.

## Not installed

Setup added no CI, webhooks, scheduled jobs, automatic dispatch or third-party
integrations. Add any of them only through a reviewed change the board's owner
approves. Optional integrations are listed in
https://github.com/2xgrowthagency/workboard-core/blob/{{CORE_COMMIT}}/docs/agent-setup.md#optional-integrations.
