import type { Standings } from '@questera/contracts';
import type { GameSession, Prisma } from './generated/prisma/client.js';
import { reviewEndsAt } from './session-policy.js';

const selectRun = { id: true, position: true, completedAt: true, attempts: { select: { challengeId: true, answer: true, status: true } } } as const;

export async function sessionRoster(tx: Prisma.TransactionClient, session: GameSession) {
  if (session.format === 'TEAM') {
    const teams = await tx.sessionTeam.findMany({
      where: { sessionId: session.id },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true, name: true, run: { select: selectRun },
        members: { orderBy: [{ registeredAt: 'asc' }, { playerId: 'asc' }], select: { player: { select: { displayName: true } } } },
      },
    });
    return teams.map(({ members, ...team }) => ({
      ...team, members: members.map(({ player }) => player.displayName ?? 'Player'),
    }));
  }
  const players = await tx.sessionRegistration.findMany({
    where: { sessionId: session.id },
    orderBy: [{ registeredAt: 'asc' }, { playerId: 'asc' }],
    select: { playerId: true, player: { select: { displayName: true } }, run: { select: selectRun } },
  });
  return players.map(({ playerId, player, run }) => ({
    id: playerId, name: player.displayName ?? 'Player', run, members: [],
  }));
}

export function standingsFor(session: GameSession, now: Date, roster: Awaited<ReturnType<typeof sessionRoster>>): Standings | null {
  if (session.competition !== 'FASTEST_FINISH' || session.cancelledAt) return null;
  const deadline = reviewEndsAt(session);
  const entries = roster.flatMap(({ name, run }) => run ? [{
    id: run.id, name, points: run.position,
    elapsedMs: run.completedAt === null ? null : run.completedAt.getTime() - session.startsAt.getTime(),
  }] : []);
  entries.sort((a, b) => b.points - a.points ||
    (a.elapsedMs ?? Infinity) - (b.elapsedMs ?? Infinity) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  let rank = 0;
  return {
    state: now >= deadline ? 'FINAL' : 'PROVISIONAL',
    reviewEndsAt: deadline.toISOString(),
    entries: entries.map((entry, i) => {
      const previous = entries[i - 1];
      if (!previous || previous.points !== entry.points || previous.elapsedMs !== entry.elapsedMs) rank = i + 1;
      return { ...entry, rank };
    }),
  };
}
