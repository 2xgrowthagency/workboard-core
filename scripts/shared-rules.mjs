import { SHA, requireThat as ensure } from './workboard-adopter.mjs';
import { canonical, digest } from './workboard-channel.mjs';
import { checkReview, currentRules } from './shared-publication.mjs';

// Work facts and observed evidence stay with the caller. Only canonical public
// commit coordinates go to the publication observer.
export async function beginOperation(client, { phase, job, head }) {
  ensure(['brief', 'handoff', 'verification', 'merge'].includes(phase), 'unknown operation');
  ensure(typeof job === 'string' && job.trim(), 'missing stable job identity and scope');
  ensure((head === null && ['brief', 'handoff'].includes(phase)) || (typeof head === 'string' && SHA.test(head)), 'exact work head required');
  const { snapshot, publication, data } = await currentRules(client);
  return { snapshot, publication, phase, job_sha256: digest(job), head, sequence: data.sequence,
    entry_sha256: data.entry_sha256, commit: data.commit, manifest_sha256: data.manifest_sha256,
    rules_sha256: data.rules_sha256, required: data.rules[phase] };
}

export async function recheckOperation(client, started, work) {
  const current = await beginOperation(client, work);
  // An unrelated source merge can move main without changing the publication.
  const binding = ({ snapshot, ...receipt }) => canonical(receipt);
  ensure(binding(started) === binding(current), 'work or rules changed: revalidate evidence without changing scope');
  const { local, evidence, review, author, verification } = work;
  ensure(local?.authority === true && local.custody === true && local.holds_clear === true && local.policy_passed === true,
    'unresolved authority, custody, hold or local policy');
  for (const field of current.required) {
    ensure(evidence && Object.hasOwn(evidence, field) && typeof evidence[field] === 'string' && evidence[field].trim(), `missing information: ${field}`);
  }
  if (['verification', 'merge'].includes(current.phase)) {
    checkReview(review, author, current.head);
    ensure(review.publication === current.publication && review.job_sha256 === current.job_sha256, 'review needs current rules and job');
  }
  if (current.phase === 'merge') {
    ensure(local.green === true && local.named_merger === evidence.merger && local.named_merger !== author
      && !/^(none|unknown|tbd)$/i.test(evidence.merger.trim()), 'green checks and authorized named merger required');
    ensure(verification?.phase === 'verification' && verification.status === 'EVIDENCE_CHECKED'
      && verification.publication === current.publication && verification.head === current.head
      && verification.entry_sha256 === current.entry_sha256 && verification.rules_sha256 === current.rules_sha256
      && verification.job_sha256 === current.job_sha256 && verification.review_sha256 === digest(canonical(review)), 'fresh verification receipt required');
  }
  return { ...current, status: 'EVIDENCE_CHECKED', review_sha256: review ? digest(canonical(review)) : null,
    evidence_sha256: digest(canonical(current.required.map(key => evidence[key]))), activation_authorized: false };
}
