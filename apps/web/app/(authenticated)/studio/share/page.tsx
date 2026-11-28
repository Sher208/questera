import Link from 'next/link';
import { notFound } from 'next/navigation';
import { gameRequest } from '../../game-api';
import { EmptyState, PageHeading, SectionPanel } from '../../page-ui';
import { formatSessionDate } from '../../standings';
import { loadStudio } from '../actions';
import { CopyCode } from '../../copy-code';
import { PrivateJoinKey, type JoinKeyState } from './private-join-key';

async function replaceKey(id: string): Promise<JoinKeyState> {
  'use server';
  const response = await gameRequest(`sessions/${encodeURIComponent(id)}/invitations`, {});
  if (!response.ok) return { error: 'Couldn’t generate a key for this session. Check whether registration is still open.' };
  const { inviteCode }: { inviteCode: string } = await response.json();
  return { inviteCode };
}

export default async function ShareSessionPage({ searchParams }: { searchParams: Promise<{ experience?: string }> }) {
  const { experience: id } = await searchParams;
  const { experiences, shareableSessions } = await loadStudio();
  const experience = experiences.find(item => item.id === id);
  if (!experience) notFound();
  const sessions = shareableSessions.filter(session => session.experienceId === experience.id);

  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/studio" className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted hover:text-accent">
        <span aria-hidden="true">←</span> Studio
      </Link>
      <PageHeading title="Share session" description={experience.draft.title} />
      <div className="grid gap-4">
        {sessions.length === 0 && (
          <SectionPanel title="Scheduled sessions"><EmptyState>No sessions open for registration.</EmptyState></SectionPanel>
        )}
        {sessions.length > 0 && <p className="text-sm text-muted">Players can paste a key in Explore → Join with a hunt key.</p>}
        {sessions.map(session => (
          <SectionPanel key={session.id} title={formatSessionDate(session.startsAt)}>
            <div className="section-body grid gap-3 text-sm">
              <p>{session.format === 'TEAM' ? 'Team' : 'Solo'} · {session.visibility === 'PRIVATE' ? 'Private' : 'Public'}</p>
              {session.visibility === 'PRIVATE'
                ? <PrivateJoinKey sessionId={session.id} replace={replaceKey.bind(null, session.id)} />
                : <CopyCode label="Hunt key" value={session.id} />}
              <Link className="text-accent font-semibold justify-self-start" href={`/live/${session.id}`}>Open in Live</Link>
            </div>
          </SectionPanel>
        ))}
      </div>
    </div>
  );
}
