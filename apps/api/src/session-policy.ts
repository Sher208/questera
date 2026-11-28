import { createHash } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import type { SessionStatus } from '@questera/contracts';
import type { GameSession, Prisma, SessionTeam } from './generated/prisma/client.js';

export function inviteDigest(code: string) {
  return createHash('sha256').update(code).digest('hex');
}

export async function lockSession(tx: Prisma.TransactionClient, id: string, mode: 'write' | 'play' | 'snapshot') {
  if (mode === 'play') {
    const [session] = await tx.$queryRaw<GameSession[]>`
      SELECT * FROM "GameSession" WHERE "id" = ${id}::uuid FOR SHARE
    `;
    return session;
  }
  // Exclusive against session writes and gameplay. Compatible with foreign key checks.
  const [session] = await tx.$queryRaw<GameSession[]>`
    SELECT * FROM "GameSession" WHERE "id" = ${id}::uuid FOR NO KEY UPDATE
  `;
  return session;
}

export function sessionStatus(session: Pick<GameSession, 'startsAt' | 'endsAt' | 'cancelledAt'>, now: Date): SessionStatus {
  if (session.cancelledAt) return 'CANCELLED';
  if (now < session.startsAt) return 'UPCOMING';
  return now >= session.endsAt ? 'CLOSED' : 'ACTIVE';
}

export function reviewEndsAt(session: Pick<GameSession, 'endsAt' | 'reviewMinutes'>) {
  return new Date(session.endsAt.getTime() + session.reviewMinutes * 60_000);
}

export function requireActiveSession(session: GameSession, now = new Date()) {
  const status = sessionStatus(session, now);
  if (status === 'CANCELLED') throw new ConflictException('This session was cancelled.');
  if (status === 'UPCOMING') throw new ConflictException('This session has not started.');
  if (status === 'CLOSED') throw new ConflictException('This session has closed.');
}

export function requireRegistrationOpen(session: GameSession, now: Date) {
  if (!registrationOpen(session, now)) {
    throw new ConflictException('Registration is closed.');
  }
}

export function registrationOpen(session: GameSession, now: Date) {
  return !session.cancelledAt && now < session.endsAt && (session.allowLateEntry || now < session.startsAt);
}

export function teamRosterLocked(
  session: GameSession,
  team: Pick<SessionTeam, 'createdAt'> & { run: { id: string } | null },
  now: Date,
) {
  return !!session.cancelledAt || now >= session.endsAt || !!team.run ||
    (now >= session.startsAt && team.createdAt < session.startsAt);
}
