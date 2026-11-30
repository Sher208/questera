import { CalendarDays, Pencil, Radio, ClipboardCheck } from 'lucide-react';
import Link from 'next/link';
import { groupHostedSessions, HostedSessionList, loadHostedSessions, SessionMetrics } from '../hosted-sessions';
import { WorkspaceAction } from '../workspace-ui';
import { EmptyCard, PageHeading } from '../page-ui';

export default async function GamemasterOverview() {
  const { active, upcoming, reviewing } = groupHostedSessions(await loadHostedSessions());

  return (
    <>
      <PageHeading title="Gamemaster overview" description="Create experiences, manage sessions and review player progress."
        action={<Link className="button" href="/studio">Open Studio</Link>} />
      <div className="grid gap-4 sm:gap-5">
        <SessionMetrics metrics={[
          { label: 'In progress', value: active.length },
          { label: 'Upcoming', value: upcoming.length },
          { label: 'Open for review', value: reviewing.length },
        ]} />
        <div className="workspace-actions">
          <WorkspaceAction href="/studio" icon={Pencil} title="Create an experience" description="Write stories, build challenges and publish experiences." />
          <WorkspaceAction href="/live" icon={Radio} title="Manage sessions" description="Prepare your sessions and follow the action live." />
          {reviewing.length > 0 && <WorkspaceAction href={`/live/${reviewing[0].id}?view=review`} icon={ClipboardCheck} title="Review submissions" description={`${reviewing.length} sessions have an open review period.`} />}
        </div>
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
