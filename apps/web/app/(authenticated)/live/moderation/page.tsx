import type { SessionStatus } from '@questera/contracts';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { gameRequest } from '../../game-api';
import { EmptyState, PageHeading, SectionPanel, StatusBadge } from '../../page-ui';
import { formatSessionDate } from '../../standings';

type ModerationSession = {
  id: string; title: string; host: string | null; startedAt: string; status: SessionStatus;
  visibility: 'PUBLIC' | 'PRIVATE'; unlisted: boolean; canUnlist: boolean; canCancel: boolean;
  moderation: { action: 'UNLIST' | 'CANCEL'; reason: string; createdAt: string }[];
};

const statusLabels: Record<SessionStatus, string> = { UPCOMING: 'Upcoming', ACTIVE: 'In progress', CLOSED: 'Closed', CANCELLED: 'Cancelled' };

async function moderate(sessionId: string, after: string | undefined, form: FormData) {
  'use server';
  const response = await gameRequest(`moderation/sessions/${encodeURIComponent(sessionId)}`, {
    action: form.get('action'), reason: form.get('reason'),
  });
  const query = new URLSearchParams(after ? { after } : {});
  if (!response.ok) query.set('failed', sessionId);
  redirect(query.size ? `/live/moderation?${query}` : '/live/moderation');
}

export default async function SessionModeration({ searchParams }: { searchParams: Promise<{ after?: string; failed?: string }> }) {
  const { after, failed } = await searchParams;
  const response = await gameRequest(after ? `moderation/sessions?after=${encodeURIComponent(after)}` : 'moderation/sessions');
  if (response.status === 403) notFound();
  if (response.status === 400 && after) redirect('/live/moderation');
  if (!response.ok) throw new Error('Unable to load sessions for moderation.');
  const { sessions, nextCursor }: { sessions: ModerationSession[]; nextCursor: string | null } = await response.json();
  return (
    <>
      <Link href="/live" className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted hover:text-accent">
        <span aria-hidden="true">←</span> Live sessions
      </Link>
      <PageHeading title="Session moderation" />
      <div className="grid gap-4">
        {!sessions.length && <SectionPanel title="Scheduled sessions"><EmptyState>No sessions on this page.</EmptyState></SectionPanel>}
        {sessions.map(session => (
          <SectionPanel title={session.title} key={session.id}>
            <div className="section-body grid gap-3 text-sm">
              <div className="flex flex-wrap gap-2">
                <StatusBadge>{statusLabels[session.status]}</StatusBadge>
                <StatusBadge>{session.visibility === 'PRIVATE' ? 'Private' : session.unlisted ? 'Unlisted' : 'Public'}</StatusBadge>
              </div>
              <p>{session.host ?? 'Gamemaster'} · <time dateTime={session.startedAt}>{formatSessionDate(session.startedAt)}</time></p>
              {session.moderation.map(entry => (
                <div key={entry.action} className="grid gap-1 border-s-2 border-line ps-3">
                  <p className="font-semibold">{entry.action === 'UNLIST' ? 'Unlisted' : 'Cancelled'} · {formatSessionDate(entry.createdAt)}</p>
                  <p className="wrap-break-word whitespace-pre-wrap text-muted">{entry.reason}</p>
                </div>
              ))}
              {failed === session.id && <p className="hunt-feedback" role="alert">The moderation action could not be saved.</p>}
              {(session.canUnlist || session.canCancel) && (
                <form className="grid gap-3" action={moderate.bind(null, session.id, after)}>
                  <label className="grid gap-1.5 font-medium">Reason
                    <textarea name="reason" className="form-field min-h-20 font-normal" maxLength={1000} required />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {session.canUnlist && <button className="button-secondary" name="action" value="UNLIST">Unlist session</button>}
                    {session.canCancel && <button className="button-secondary" name="action" value="CANCEL">Cancel session</button>}
                  </div>
                </form>
              )}
            </div>
          </SectionPanel>
        ))}
        {nextCursor && <Link className="button-secondary justify-self-start" href={`/live/moderation?after=${nextCursor}`}>More sessions</Link>}
      </div>
    </>
  );
}
