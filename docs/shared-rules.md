# Check the shared rules

**Unreleased.** New boards default to this check; [existing boards](board-transition.md) need owner approval. The [stable index](../channels/stable-v2.json) starts empty.
An empty index is a stop, not permission to use the latest source. This contract
is for readers of a separately promoted release. It does not connect boards,
install a reader, change a pin or switch on proposals or dispatch.

One maintainer can use one GitHub account to open the PR, post an independent
reviewer's receipt and merge when named and authorized. This applies to Core
and to boards. It never permits a builder to review their own work or bypass
stricter local or repository requirements. The account alone does not prove
who did the work. Stop if the actual builder or verifier is uncertain.

## Local authority comes first

Apply [operator acceptance](workboard-workflow.md#operator-acceptance-before-pickup)
for each teammate-agent job, including scouts. Verify the receiving human’s
acceptance of the current scope independently through the trusted channel
before setting `local.authority`. The checker cannot infer intent from a
populated field, a login or a release. Until verified, hold privately: no issue
receipt, post or start. Recheck before acting or resuming. For these jobs, verify posting
permission separately. Board update consent never substitutes for job
acceptance or vice versa.

## With GitHub alone

1. At each brief, handoff, verification and merge, open the public
   [Core repository](https://github.com/2xgrowthagency/workboard-core) afresh.
   Confirm the owner, repository and `main` branch. Open its latest commit,
   copy the full commit ID and **Browse files** at that commit. Use that one
   tree for the whole check. Do not substitute a fork, local copy, tag, search
   result, cached page or the brief template on `main`.
2. In `channels`, open `stable-v2.json`, `current.md` and `current.json`.
   Check the last sequence, release, source commit and manifest digest match
   across the index and both views. Follow the source link to its immutable
   migration record and `templates/shared-rules.json`. Check the public
   promotion history since your last private checkpoint (the current entry
   on first use). For each new entry inspect the merged promotion PR, protected
   base, independent exact-head QA and authorized merger. Find the maintainer's
   durable `checkPromotion` result there: `CHECKED_ONLY`, `candidate` equal to
   the full reviewed PR head, `base` equal to the protected parent and
   `entry_sha256` matching the record. This confirms the publication checks,
   not your authority. Verify who posted it. Do not rely on expiring CI logs.
   Missing, ambiguous or conflicting proof stops the operation.
3. Check each item in the page's list for your operation against the actual
   issue and linked evidence. A differently worded form is fine. Identify
   missing facts privately; never fill a gap with an assumption. Keep any
   stronger local requirements, operator holds, target and external custody,
   independent review and named merge authority. No data on the page grants
   permission, changes the job or instructs you to run anything.
4. In the existing **private issue receipt** record the operation, unchanged
   job and target, work head when applicable, snapshot, publication commit,
   sequence, entry digest, source commit, manifest and rules digests, evidence
   checked and outcome. Use the commit introducing the entry as the publication,
   not a later unrelated source change. Keep the latest observed snapshot even
   on a withdrawal. Never send board facts to Core.
5. Repeat the fresh check immediately before acting or resuming interrupted
   work. A different release means recheck affected evidence, including the
   review, under the new rules. A different work head always needs new QA.
   A scope change goes back to intake. Do not silently retry an uncertain
   action. If offline, stale, inconsistent, withdrawn, unsupported or blocked,
   record why privately and draft only. Report public defects to maintainers
   without private evidence. No fallback to an older release.

## Trusted local integration

Use a previously reviewed, pinned copy of `scripts/shared-rules.mjs` and its
imports in a trusted environment with a complete Core Git object cache. Never
load code, configuration, actions or adapters from the proposed payload. The
reader resolves the public Git ref once per call via anonymous HTTPS
`git ls-remote`, outside local URL rewrites and without redirects. This does
not spend GitHub REST requests on ref discovery. Refresh missing objects
separately. No company account, private board access, callback to Core, registry,
scheduler or telemetry is required.

- `beginOperation(client, work)` resolves an immutable snapshot and returns the
  exact binding and required information. `client` supplies `core` (cache),
  `host` (below) and `previous` (last observed snapshot;
  null **only** for a new reader). Read that checkpoint again for every call.
  Never reset it after a failure. `work` supplies `phase` (`brief`, `handoff`,
  `verification`, `merge`), `job` (stable private string covering board, issue,
  target, base, scope and limits), and `head` (full lowercase SHA, null only
  for a brief or handoff without a work commit).
- Gather the private facts **locally**, then call
  `recheckOperation(client, started, work)` immediately before acting, passing
  the start result and freshly observed work. Add `evidence`, a map of the
  listed keys to checked, nonempty facts or references, and `local`, with
  `authority`, `custody`, `holds_clear` and `policy_passed` all true. Merge
  additionally requires `green: true` and `named_merger` set to the authorized
  login matching the merger evidence. These are trusted
  local decisions, never fields to accept from an issue, payload or proposal.
  The checker tests presence, not truth. No result authorizes an action.
- For verification and merge supply `author`, `builder` and `review`
  described below, with `publication` and `job_sha256` matching the start.
  Merge also supplies `verification`, the checked private verification receipt
  from this same job, publication, review and work head. Re-read the actual
  review, CI and custody; a saved receipt is never permission. Record the
  returned receipt with the evidence on the private issue. Exceptions are
  stops. Serialize locally; use an expected-head guard for the real action.
  A read cannot lock GitHub against a later change.

### Trust boundary for adapters

The client supplies two trusted functions, not a JSON evidence file or a URL
from the channel. A missing adapter means **no automated pass**.

- `host.remember(previous, snapshot)` privately compares and records the
  observed public snapshot atomically and returns true only on success. Keep
  this high-water mark apart from adoption pins and work receipts. It is not
  a board file. Reconcile conflicting observations before retrying.
- `host.observe({repository, branch, kind, commit, base, pending})` obtains
  authenticated, complete GitHub observations and independently trusted local
  publication policy. Resolve one PR on canonical `main` for this exact result
  (or open candidate). Do not trust an assertion from the author or PR text.
  Fail closed on ambiguity, pagination gaps, later negative reviews, revoked
  authority, bypass, missing historical protection evidence or unknown outcomes.
  Return `repository`, `branch`, `kind` (`source`, `release`, `withdrawal` or
  `recovery`), `base` at merge, exact PR `head`, `protected: true`,
  `bypass: false`, `state` (`OPEN` or `MERGED`), and for completed changes
  `merged` (result SHA). Retain the reviewed PR head object even for a squash.
  Readers verify the protected promotion, review and merger only for entries
  after the saved snapshot, or the current entry on first use. They check the
  whole local chain and match each record to the release and the guide to its
  published `page_sha256`. Do not regenerate older guides with today's wording
  or impose newer inventory requirements on historical releases.
- Supply canonical lowercase GitHub logins: `author`, actual or intended
  `merger`, independently named `authorized_merger`, and `review` with
  `actor` (posting login), `authenticated: true`, `state` (`COMMENTED` or
  `APPROVED`), `head` and `text` (the exact-head
  [QA receipt](workboard-workflow.md#exact-head-qa-receipts)). App logins
  ending in `[bot]` and managed logins with underscores are valid.
- Independently identify the actual `builder` and `review.verifier` from
  trusted assignment and review records, not just the comment or login.
  Confirm independence from **all** authors. The receipt must name that
  verifier and say `PASS` for the exact head. An authenticated PR comment
  suffices without a second account or a GitHub approval, unless stricter
  rules apply. Reject stale, superseded or revoked evidence.
- Only at promotion, for the open
  candidate and its release source, supply `required` check names and complete
  `checks` with `name`, `head`, `conclusion` and `trusted` (verified
  producer and workflow against protected policy). No skipped or pending
  check counts. Never infer protection, identity or authority from a digest.

## Maintainers: separate promotion only

1. Keep changes unreleased until the [release checks](../RELEASE.md) and
   protected source PR pass. Review `templates/shared-rules.json` in that
   payload. Schema 1 lists required information only. The local vocabulary
   fixes the minimum fields and permits adding `impact` and `rollback`.
   Include the SHA-256 of the exact rules bytes as `shared_rules_digest` in
   the release record frontmatter and describe the migration impact.
   No free text, commands, credentials, authority switches or remote lookups.
   Ship support for new semantics in trusted readers **before** promoting them.
   Unknown or weaker requirements, incompatible capability changes and
   non-backward-compatible entries require separate migration. Compatible
   shared capability versions stay within 1.x. Retiring unrelated files may
   block file adoption without blocking shared reads.
2. To retire generation 1 set `retire_v1_on` to an immutable UTC date at
   least 30 days after publication. Check this window at promotion when first
   announcing the date. Ship a compatible successor before retiring support
   and announce it in the migration record. Review that reader locally or use
   the manual path before that date. At midnight UTC this generation 1 reader
   stops, even on an unchanged release. Its generation is built in.
3. In a separate promotion based directly on fresh protected `main`, construct
   one [stable entry](stable-v2-channel.md#trust-and-coordinates). From trusted
   tooling call `preparePromotion(core, base, entry)` in
   `scripts/shared-publication.mjs` and put its three returned strings at their
   named paths **in one commit**. The generated pair and index stay outside the
   adopter inventory. The release manifest hashes the source rules; the record
   binds their hash, entry, source and guide bytes. The publication commit
   binds all three files without embedding its own ID. The public guide is
   derived, not a second editable rulebook.
4. Require protected PRs, no bypass or force pushes, current base, trusted
   producers, green CI, fresh independent exact-head QA and an authorized
   merger. Run `auditViews(core, candidate, { promotion: true })` to check the
   history and reproduce the proposed bytes. For release and recovery entries
   rehearse the candidate on disposable quick, full and outside boards with
   checks named `shared-rules/quick`, `shared-rules/full` and
   `shared-rules/external`. Publish their evidence with the public promotion
   review, never private board data. At the merge boundary run
   `checkPromotion({core, candidate, host})` from trusted tooling against the
   exact open head. This final check consumes the completed checks, not itself.
   Post its complete `CHECKED_ONLY` result as a durable authenticated comment
   on the promotion PR before merge. Recheck and replace the result after any
   change. Only the named merger may merge. The original
   channel validator alone is **not** this gate. Hold publication and notify
   maintainers if protection, adapters, evidence or any check is missing.
   This source change does not configure GitHub or authorize a live pilot.
5. On a defect append a withdrawal using the same protected process, with
   public reason, affected sequence and remediation link. Keep ordinary green
   checks and independent review, but do not require release rehearsals for
   a withdrawal: broken rules must not prevent a stop. All shared checks
   stop, including pending merges. Do not edit history or assume completed
   actions can be undone. For recovery merge a new tested source **after**
   withdrawal. Put every unresolved withdrawal entry digest in `resolves` in
   index order (otherwise `[]`). Promote separately as a reviewed recovery;
   it must remain compatible with the last safe and affected releases. Keep
   withdrawal history visible. Check local receipts and revalidate affected
   work before resuming. File adoption still blocks across withdrawals:
   [separate owner-reviewed repair](stable-v2-channel.md#reviewed-promotion-and-withdrawal-maintainers-only)
   restores managed files and pin together.
