import type { HostedSession, SessionStatus } from '@questera/contracts';
import Link from 'next/link';
import { gameRequest } from './game-api';
import { SectionPanel, StatusBadge } from './page-ui';
import { formatSessionDate } from './standings';

const statusLabels: Record<SessionStatus, string> = {
  UPCOMING: 'Upcoming', ACTIVE: 'In progress', CLOSED: 'Play ended', CANCELLED: 'Cancelled',
};

export function SessionStatusBadge({ status }: { status: SessionStatus }) {
  return <StatusBadge tone={status === 'ACTIVE' ? 'accent' : status === 'CANCELLED' ? 'warning' : 'neutral'}>
    {statusLabels[status]}
  </StatusBadge>;
}

export async function loadHostedSessions(): Promise<HostedSession[]> {
  const response = await gameRequest('sessions/hosted');
  if (!response.ok) throw new Error('Unable to load hosted sessions.');
  return response.json();
}

export function groupHostedSessions(sessions: HostedSession[]) {
  return {
    active: sessions.filter(session => session.status === 'ACTIVE'),
    upcoming: sessions.filter(session => session.status === 'UPCOMING').reverse(),
    reviewing: sessions.filter(session => session.status === 'CLOSED' && session.reviewOpen)
      .sort((a, b) => a.reviewEndsAt.localeCompare(b.reviewEndsAt)),
    past: sessions.filter(session => session.status === 'CLOSED' && !session.reviewOpen),
    cancelled: sessions.filter(session => session.status === 'CANCELLED'),
  };
}

export function SessionMetrics({ metrics }: { metrics: { label: string; value: number | string }[] }) {
  return (
    <dl className="grid grid-cols-3 divide-x divide-line rounded-card border border-line bg-white shadow-panel">
      {metrics.map(({ label, value }) => (
        <div key={label} className="flex min-w-0 flex-col-reverse gap-1 px-2.5 py-3 sm:px-5 sm:py-4">
          <dt className="text-xs leading-snug text-muted sm:text-sm">{label}</dt>
          <dd className="text-xl leading-tight font-semibold wrap-break-word tabular-nums sm:text-2xl">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function HostedSessionList({ title, sessions }: { title: string; sessions: HostedSession[] }) {
  return (
    <SectionPanel title={title}>
      <ul className="divide-y divide-line">
        {sessions.map(session => {
          const reviewing = session.status === 'CLOSED' && session.reviewOpen;
          const date = reviewing ? session.reviewEndsAt : session.startsAt;
          return (
            <li key={session.id}>
              <Link href={`/live/${session.id}`}
                className="flex min-w-0 flex-wrap items-center justify-between gap-x-5 gap-y-2 p-4 hover:bg-surface focus-visible:-outline-offset-4 sm:px-5">
                <span className="min-w-0">
                  <span className="block wrap-break-word font-semibold">{session.title}</span>
                  <span className="mt-1 block text-sm text-muted">
                    {reviewing && 'Review ends '}
                    <time dateTime={date}>{formatSessionDate(date)}</time>
                  </span>
                </span>
                <span className="text-sm text-muted">
                  {session.registeredPlayers}/{session.capacity} seats · {session.format === 'TEAM' ? 'Team' : 'Solo'}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </SectionPanel>
  );
}
