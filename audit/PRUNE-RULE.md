# Prune rule (committed before ablation eval)

**Date:** 2025-12-24 (America/Vancouver)

**Decision rule:** Compare median total scores (automated probes + blinded judge,
each 0–5, sum 0–10) across conditions A, B, and C for the single eval task
defined in `audit/eval/TASK.md`.

- **Default:** Drop a larger instruction bundle unless its median beats the
  smaller bundle’s median by **at least 2 points** on the same task.
- Apply pairwise: if A’s median is not ≥2 above B’s, recommend B over A for
  the bytes A adds beyond B; if A’s median is not ≥2 above C’s, recommend C
  over A for the bytes A adds beyond C.
- **Safety carve-out:** Never recommend removing text that is solely a safety
  rule (approvals, merges, money, live ads, billing, deletions, privacy,
  secrets, messaging people) unless a check fully enforces the same rule.
- **Enforcement first:** Claims classified as mechanically enforceable should
  become tests, scripts, or schemas before their prose is dropped.

**Scoring:**

- **Probes (0–5):** See `audit/eval/RUBRIC.md` — binary checkpoints run on the
  agent’s final tree without reading transcripts.
- **Judge (0–5):** Blinded diff + probe summary only; no branch names, SHAs, or
  condition labels.

**Sample:** Three replicates per condition is a small sample; treat margins
under 2 points as inconclusive and say so in the report.