import { ConflictException } from '@nestjs/common';
import type { Challenge } from '@questera/contracts';
import type { Prisma } from './generated/prisma/client.js';

export async function challengeRetryPolicy(tx: Prisma.TransactionClient, runId: string, challenge: Challenge, now = new Date()) {
  // Unusable GPS readings never consume an attempt or start a configured cooldown.
  const where: Prisma.ChallengeAttemptWhereInput = {
    runId, challengeId: challenge.id,
    OR: [{ locationResult: null }, { locationResult: 'OUTSIDE_RADIUS' }, { locationResult: 'VERIFIED' }],
  };
  const [used, lastRejection] = await Promise.all([
    tx.challengeAttempt.count({ where }),
    tx.challengeAttempt.findFirst({
      where: { ...where, status: 'REJECTED' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { createdAt: true, reviewedAt: true },
    }),
  ]);
  const { maxAttempts, retryDelaySeconds } = challenge.rules;
  const retryAt = lastRejection && retryDelaySeconds > 0
    ? new Date((lastRejection.reviewedAt ?? lastRejection.createdAt).getTime() + retryDelaySeconds * 1000)
    : null;
  const remaining = maxAttempts === null ? null : Math.max(0, maxAttempts - used);
  return { used, remaining, exhausted: remaining === 0, retryAt: retryAt?.toISOString() ?? null, retryBlocked: retryAt !== null && retryAt > now };
}

export async function requireRetryAllowed(tx: Prisma.TransactionClient, runId: string, challenge: Challenge) {
  const policy = await challengeRetryPolicy(tx, runId, challenge);
  if (policy.exhausted) throw new ConflictException('No attempts remain for this challenge.');
  if (policy.retryBlocked) throw new ConflictException(`You can try again after ${policy.retryAt}.`);
}
