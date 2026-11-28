import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BackLink, EmptyState, PageHeading, SectionPanel } from '../../page-ui';
import { formatSessionDate } from '../../standings';
import { loadStudio } from '../actions';

export default async function ShareSessionPage({ searchParams }: { searchParams: Promise<{ experience?: string }> }) {
  const { experience: id } = await searchParams;
  const { experiences, shareableSessions } = await loadStudio();
  const experience = experiences.find(item => item.id === id);
  if (!experience) notFound();
  const sessions = shareableSessions.filter(session => session.experienceId === experience.id);

  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href="/studio">Studio</BackLink>
      <PageHeading title="Share session" description={experience.draft.title} />
      <div className="grid gap-4">
        {sessions.length === 0 && (
          <SectionPanel title="Scheduled sessions"><EmptyState>No sessions open for registration.</EmptyState></SectionPanel>
        )}
        {sessions.map(session => (
          <SectionPanel key={session.id} title={formatSessionDate(session.startsAt)}>
            <div className="section-body grid gap-3 text-sm">
              <p>{session.format === 'TEAM' ? 'Team' : 'Solo'} · {session.visibility === 'PRIVATE' ? 'Private' : 'Public'}</p>
              <Link className="button-secondary justify-self-start" href={`/live/${session.id}?view=setup`}>Open session setup</Link>
            </div>
          </SectionPanel>
        ))}
      </div>
    </div>
  );
}
