import type { Challenge } from '@questera/contracts';
import type { ChallengeRun } from './generated/prisma/client.js';

export function activeChallenge(challenges: Challenge[], run: Pick<ChallengeRun, 'position' | 'activeChallengeId'>) {
  return run.position === 0 ? challenges[0] : challenges.find(({ id }) => id === run.activeChallengeId);
}
