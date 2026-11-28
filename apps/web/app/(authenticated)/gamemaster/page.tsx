import { CalendarDays } from 'lucide-react';
import Link from 'next/link';
import { groupHostedSessions, HostedSessionList, loadHostedSessions, SessionMetrics } from '../hosted-sessions';
import { EmptyCard, PageHeading } from '../page-ui';

export default async function GamemasterOverview() {
  const { active, upcoming, reviewing } = groupHostedSessions(await loadHostedSessions());

  return (
    <>
      <PageHeading title="Gamemaster" description="Prepare upcoming hunts and run your live sessions."
        action={<Link className="button-secondary" href="/studio">Open Studio</Link>} />
      <div className="grid gap-4 sm:gap-5">
        <SessionMetrics metrics={[
          { label: 'In progress', value: active.length },
          { label: 'Upcoming', value: upcoming.length },
          { label: 'Open for review', value: reviewing.length },
        ]} />
        {active.length > 0 && <HostedSessionList title="In progress" sessions={active} />}
        {reviewing.length > 0 && <HostedSessionList title="Open for review" sessions={reviewing} />}
        {upcoming.length > 0 && <HostedSessionList title="Coming up" sessions={upcoming.slice(0, 3)} />}
        {active.length + reviewing.length + upcoming.length === 0 && (
          <section aria-labelledby="session-overview" className="grid gap-3">
            <h2 id="session-overview" className="section-heading">Hosted sessions</h2>
            <EmptyCard icon={CalendarDays} title="No active or upcoming sessions">
              Schedule a hunt from a published experience in Studio.
            </EmptyCard>
          </section>
        )}
        <Link className="button-secondary justify-self-start" href="/live">All sessions</Link>
      </div>
    </>
  );
}
