# Set up a Workboard from your agent

1. **Create a private Workboard.** Install Git, Node.js, and the GitHub CLI.
   Run `gh auth status` and create an empty private GitHub repository. Clone
   Workboard Core, retain its remote as `core`, and use your private
   repository as `origin`. From a Bash-compatible shell, replace the quoted
   placeholders before running:

   ```bash
   git clone '<WORKBOARD_CORE_URL>' workboard
   cd workboard
   git remote rename origin core
   git remote add origin '<PRIVATE_WORKBOARD_URL>'
   cp projects.example.yaml projects.yaml
   ```

   Fill in the verified absolute Workboard and target checkout paths in
   `projects.yaml`. Keep credentials outside the repository. Commit and push
   the configuration to your private `origin`:

   ```bash
   git add projects.yaml
   git commit -m "Configure private Workboard"
   git push -u origin main
   ```

   [Private repository setup](new-workboard-initialization.md#recommended-repository-shape)

2. **Pick one root agent and validate the checkout.** Use an agent that can
   run shell commands and Git at the Workboard root. Leave scheduling and
   event wakes disabled. From a clean, pushed `main`, run:

   ```bash
   node scripts/check-workboard-git-preflight.mjs --repo "$PWD" &&
     node scripts/check-workboard-capabilities.mjs --repo "$PWD" &&
     node scripts/check-workboard-queue.mjs --repo "$PWD" --capacity 1
   ```

   Continue after preflight reports `READY` or `UPDATED`, the capability
   manifest reports `VALID`, and the new queue reports `NOTHING_TO_CLAIM`.
   App-native saved projects are part of the Codex Desktop setup. Other
   hosts can use portable worker sessions. [Onboarding checks](team-onboarding.md#validate-the-checkout)

3. **File a GitHub issue.** Use GitHub issues as the system of record for
   scope, ownership, and status. Give the issue a bounded outcome, acceptance
   criteria, and guardrails. If you want packet lanes for execution and
   proof, create a packet and put the issue's absolute URL in its Context
   section. [Intake guide](intake-guide.md#suggested-creation-flow)

4. **Run a manual dispatch smoke test.** Give a single worker a disposable
   or no-write target and ask it to return `SMOKE_TEST_OK`. On an issue-only
   board, direct the worker from the issue and record the target, its result,
   and proof of a single dispatch in the issue. On a packet board, follow the
   [manual packet canary](new-workboard-initialization.md#phase-4-required-initial-smoke-test),
   including the canonical callback or portable reconciliation evidence.
   After the manual test passes, wire GitHub events to wake the same root.
   Prove the automatic wake with a second harmless task before leaving it
   enabled. Log routine updates and message only when someone needs to act.
   Keep at most one low-frequency fallback sweep with idle pause.
   [Event-first wakes](automation-examples.md#event-first-wakes)

5. **Review the exact pull-request head.** The builder stops at the pull
   request, a non-author verifies the head and checks, the accountable human
   approves, and the designated repository owner merges. The router hands off
   the evidence. Spend, billing, and deletion each require explicit human
   approval. [Roles and merge rule](../ORCHESTRATOR.md#roles-and-merge-rule)
