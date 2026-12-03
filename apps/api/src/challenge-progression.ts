import { ConflictException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { conditionSatisfied, progressionState, type ExperienceDraft } from '@questera/contracts';
import type { ChallengeRun, Prisma } from './generated/prisma/client.js';

export async function runProgression(tx: Prisma.TransactionClient, run: ChallengeRun, draft: ExperienceDraft) {
  const attempts = await tx.challengeAttempt.findMany({
    where: { runId: run.id, status: { in: ['APPROVED', 'PENDING'] } },
    select: { challengeId: true, answer: true, status: true, submittedById: true },
  });
  return {
    ...progressionState(draft, attempts),
    approvedBy: new Map(attempts.filter(item => item.status === 'APPROVED').map(item => [item.challengeId, item.submittedById])),
  };
}

export async function requireAvailable(tx: Prisma.TransactionClient, run: ChallengeRun, draft: ExperienceDraft, challengeId: string) {
  const state = await runProgression(tx, run, draft);
  const challenge = draft.challenges.find(item => item.id === challengeId);
  if (run.completedAt || !challenge || state.states.get(challengeId) !== 'AVAILABLE') {
    throw new ConflictException('This challenge is not available. Refresh your hunt.');
  }
  return { challenge, state };
}

export async function advance(tx: Prisma.TransactionClient, run: ChallengeRun, draft: ExperienceDraft, now: Date, submittedById: string, closingReview = false) {
  let state = await runProgression(tx, run, draft);
  // Each iteration completes at least one of the at most 30 authored challenges.
  while (true) {
    const ready = draft.challenges.filter(item => item.type === 'COMPOSITE' && state.states.get(item.id) === 'AVAILABLE' &&
      conditionSatisfied(item.verification, state.completed, state.excluded, true));
    if (!ready.length) break;
    await tx.challengeAttempt.createMany({ data: ready.map(item => ({
      runId: run.id, id: randomUUID(), challengeId: item.id, status: 'APPROVED' as const, submittedById, createdAt: now,
    })) });
    state = await runProgression(tx, run, draft);
  }
  await tx.challengeRun.update({
    where: { id: run.id },
    data: { position: state.completed.size,
      ...((state.allResolved || (closingReview && state.canFinish && ![...state.states.values()].includes('PENDING_REVIEW'))) && { completedAt: now }) },
  });
}
