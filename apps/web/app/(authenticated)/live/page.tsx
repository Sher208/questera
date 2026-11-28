import { CalendarDays } from 'lucide-react';
import Link from 'next/link';
import type { ProfileResponse } from '@questera/contracts';
import { gameRequest } from '../game-api';
import { groupHostedSessions, HostedSessionList, loadHostedSessions } from '../hosted-sessions';
import { EmptyCard, PageHeading } from '../page-ui';

export default async function SessionsPage() {
  const [sessions, profileResponse] = await Promise.all([loadHostedSessions(), gameRequest('me')]);
  if (!profileResponse.ok) throw new Error('Unable to load account capabilities.');
  const profile: ProfileResponse = await profileResponse.json();
  const { active, reviewing, upcoming, past, cancelled } = groupHostedSessions(sessions);
  const groups = [
    { title: 'In progress', sessions: active },
    { title: 'Open for review', sessions: reviewing },
    { title: 'Upcoming', sessions: upcoming },
    { title: 'Past sessions', sessions: past },
    { title: 'Cancelled', sessions: cancelled },
  ];

  return (
    <>
      <PageHeading title="Sessions" description="Open a hunt to set it up, review submissions, or view results."
        action={profile.capabilities.moderate && <Link className="button-secondary" href="/live/moderation">Moderate sessions</Link>} />
      {sessions.length === 0 && (
        <section aria-labelledby="hosted-hunts" className="grid gap-3">
          <h2 id="hosted-hunts" className="section-heading">Hosted sessions</h2>
          <EmptyCard icon={CalendarDays} title="No hosted sessions yet"
            action={<Link className="button-secondary shrink-0" href="/studio">Open Studio</Link>}>
            Schedule a hunt from a published experience to manage it here.
          </EmptyCard>
        </section>
      )}
      <div className="grid gap-5">
        {groups.filter(group => group.sessions.length > 0).map(group => (
          <HostedSessionList key={group.title} title={group.title} sessions={group.sessions} />
        ))}
      </div>
    </>
  );
}
