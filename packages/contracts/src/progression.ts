import type { Challenge, ExperienceDraft } from './experience.js';

export type ChallengeState = 'LOCKED' | 'AVAILABLE' | 'PENDING_REVIEW' | 'COMPLETED' | 'EXCLUDED';
export type VerifiedChallenge = { challengeId: string; answer: string | null; status: 'APPROVED' | 'PENDING' | 'REJECTED' };

export function conditionSatisfied(condition: Challenge['unlock'], completed: Set<string>, excluded: Set<string>, evidence = false) {
  const applicable = condition.challengeIds.filter(id => !excluded.has(id));
  if (!applicable.length) return !evidence;
  const count = applicable.filter(id => completed.has(id)).length;
  const required = condition.mode === 'ALL' ? applicable.length : condition.mode === 'ANY' ? 1 : Math.min(condition.count, applicable.length);
  return count >= required;
}

/** Pure policy; only the API may authorize or commit progression. */
export function progressionState(draft: ExperienceDraft, attempts: VerifiedChallenge[]) {
  const approved = new Map(attempts.filter(item => item.status === 'APPROVED').map(item => [item.challengeId, item.answer]));
  const completed = new Set(approved.keys());
  const pending = new Set(attempts.filter(item => item.status === 'PENDING').map(item => item.challengeId));
  const excluded = new Set<string>();
  const states = new Map<string, ChallengeState>();
  let previousRequiredComplete = true;
  for (const challenge of draft.challenges) {
    const branch = challenge.branch;
    const branchExcluded = branch && (excluded.has(branch.challengeId) ||
      (approved.has(branch.challengeId) && approved.get(branch.challengeId) !== branch.option));
    const branchReady = !branch || approved.get(branch.challengeId) === branch.option;
    if (branchExcluded) excluded.add(challenge.id);
    const unlocked = draft.progression === 'SEQUENTIAL' ? previousRequiredComplete :
      draft.progression === 'OPEN' || conditionSatisfied(challenge.unlock, completed, excluded);
    const state: ChallengeState = branchExcluded ? 'EXCLUDED' : completed.has(challenge.id) ? 'COMPLETED' :
      !branchReady || !unlocked ? 'LOCKED' : pending.has(challenge.id) ? 'PENDING_REVIEW' : 'AVAILABLE';
    states.set(challenge.id, state);
    if (!challenge.optional && state !== 'COMPLETED' && state !== 'EXCLUDED') previousRequiredComplete = false;
  }
  return {
    states, completed, excluded,
    canFinish: draft.challenges.length > 0 && draft.challenges.every(item => item.optional || ['COMPLETED', 'EXCLUDED'].includes(states.get(item.id)!)),
    allResolved: draft.challenges.length > 0 && draft.challenges.every(item => ['COMPLETED', 'EXCLUDED'].includes(states.get(item.id)!)),
  };
}

/** Check every authored route with successful evidence, before publishing it. */
export function unreachableChallenge(draft: ExperienceDraft): string | null {
  let paths: VerifiedChallenge[][] = [[]];
  for (const challenge of draft.challenges) {
    const next: VerifiedChallenge[][] = [];
    for (const path of paths) {
      const state = progressionState(draft, path);
      if (state.states.get(challenge.id) === 'EXCLUDED') { next.push(path); continue; }
      if (state.states.get(challenge.id) !== 'AVAILABLE' ||
        (challenge.type === 'COMPOSITE' && !conditionSatisfied(challenge.verification, state.completed, state.excluded, true))) {
        return challenge.title || challenge.id;
      }
      const answers = challenge.type === 'CHOICE' ? challenge.options : [null];
      for (const answer of answers) next.push([...path, { challengeId: challenge.id, answer, status: 'APPROVED' }]);
      if (next.length > 256) return 'Too many routes (maximum 256 possible paths)';
    }
    paths = next;
  }
  return null;
}
