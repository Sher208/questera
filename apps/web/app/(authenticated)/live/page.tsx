import Link from 'next/link';
import type { ProfileResponse, SessionStatus } from '@questera/contracts';
import { gameRequest } from '../game-api';
import { EmptyState, PageHeading, SectionPanel } from '../page-ui';

type Session = { id: string; title: string; startsAt: string; status: SessionStatus };

const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' });
const time = new Intl.DateTimeFormat('en-IN', { timeStyle: 'short', timeZone: 'Asia/Kolkata' });

export default async function LivePage() {
  const [response, profileResponse] = await Promise.all([gameRequest('sessions/hosted'), gameRequest('me')]);
  if (!response.ok || !profileResponse.ok) throw new Error('Unable to load hosted sessions.');
  const sessions: Session[] = await response.json();
  const profile: ProfileResponse = await profileResponse.json();
  const active = sessions.filter(session => session.status === 'ACTIVE');
  const upcoming = sessions.filter(session => session.status === 'UPCOMING').reverse();
  const ended = sessions.filter(session => session.status === 'CLOSED');
  const cancelled = sessions.filter(session => session.status === 'CANCELLED');
  const groups = [
    { title: 'In progress', sessions: active },
    { title: 'Upcoming', sessions: upcoming },
    { title: 'Past sessions', sessions: ended },
    { title: 'Cancelled', sessions: cancelled },
  ];

  return (
    <>
      <PageHeading title="Live sessions" description="Open a hosted hunt to review submissions and follow player progress."
        action={profile.capabilities.moderate && <Link className="button-secondary" href="/live/moderation">Moderate sessions</Link>} />
      {sessions.length === 0 && (
        <SectionPanel title="Hosted sessions">
          <EmptyState>Scheduled hunts will appear here.</EmptyState>
        </SectionPanel>
      )}
      <div className="grid gap-8">
        {groups.filter(group => group.sessions.length > 0).map(group => (
          <SectionPanel key={group.title} title={group.title}>
            <ul className="divide-y divide-line">
              {group.sessions.map(session => (
                <li key={session.id}>
                  <Link href={`/live/${session.id}`} className="flex min-w-0 items-center justify-between gap-4 p-4 hover:bg-surface focus-visible:-outline-offset-4 sm:px-6">
                    <span className="min-w-0">
                      <span className="block wrap-break-word font-semibold">{session.title}</span>
                      <time dateTime={session.startsAt} className="mt-1 block text-sm text-muted">
                        {date.format(new Date(session.startsAt))} · {time.format(new Date(session.startsAt))} IST
                      </time>
                    </span>
                    <span aria-hidden="true" className="shrink-0 text-lg text-accent">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          </SectionPanel>
        ))}
      </div>
    </>
  );
}
