import type { HostedActivity, HostedSessionSnapshot } from '@questera/contracts';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { CopyCode } from '../../copy-code';
import { gameRequest } from '../../game-api';
import { SessionMetrics, SessionStatusBadge } from '../../hosted-sessions';
import { LiveRefresh } from '../../live-refresh';
import { BackLink, EmptyState, PageHeading, SectionPanel, StatusBadge } from '../../page-ui';
import { PhotoForm } from '../../photo-form';
import { formatSessionDate, StandingsPanel } from '../../standings';
import { SubmitButton } from '../../submit-button';
import { PrivateJoinKey, type JoinKeyState } from './private-join-key';

const time = new Intl.DateTimeFormat('en-IN', { timeStyle: 'short', timeZone: 'Asia/Kolkata' });
const activityStatus = {
  APPROVED: { label: 'Approved', tone: 'success' },
  REJECTED: { label: 'Rejected', tone: 'warning' },
  EXPIRED: { label: 'Review closed', tone: 'neutral' },
  PENDING: { label: 'Pending', tone: 'accent' },
} as const;

async function review(sessionId: string, runId: string, attemptId: string, form: FormData) {
  'use server';
  const decision = form.get('decision');
  const path = `/live/${sessionId}?view=review`;
  if (decision !== 'approve' && decision !== 'reject') redirect(`${path}&review=error`);
  const response = await gameRequest(`challenge-runs/${runId}/attempts/${attemptId}/review`, {
    approved: decision === 'approve', feedback: form.get('feedback'),
  });
  redirect(response.ok ? path : `${path}&review=error`);
}

async function replaceKey(id: string): Promise<JoinKeyState> {
  'use server';
  const response = await gameRequest(`sessions/${encodeURIComponent(id)}/invitations`, {});
  if (!response.ok) return { error: 'Couldn’t generate a key. Check whether registration is still open.' };
  const { inviteCode }: { inviteCode: string } = await response.json();
  return { inviteCode };
}

export default async function SessionPage({ params, searchParams }: {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<{ view?: string; review?: string }>;
}) {
  const { sessionId } = await params;
  const response = await gameRequest(`sessions/${encodeURIComponent(sessionId)}/live`);
  if ([400, 404].includes(response.status)) notFound();
  if (!response.ok) throw new Error('Unable to load this session.');
  const session: HostedSessionSnapshot = await response.json();
  const { view, review: reviewResult } = await searchParams;
  const finished = session.roster.filter(entry => entry.started && entry.completed >= session.total).length;
  const completed = session.status === 'CLOSED' && !session.reviewOpen;
  const defaultView = session.status === 'UPCOMING' || session.status === 'CANCELLED' ? 'setup'
    : completed ? session.standings ? 'results' : 'roster' : 'review';
  const views = [
    { id: 'setup', label: 'Setup' },
    { id: 'review', label: 'Review' },
    { id: 'roster', label: 'Roster' },
    { id: 'activity', label: 'Activity' },
    ...(session.standings ? [{ id: 'results', label: 'Results' }] : []),
  ];
  const current = views.find(tab => tab.id === view)?.id ?? defaultView;

  return (
    <>
      <LiveRefresh path={`sessions/${sessionId}`} />
      <BackLink href="/live">All sessions</BackLink>
      <PageHeading title={session.title}
        description={`${session.format === 'TEAM' ? 'Team' : 'Solo'} · ${session.visibility === 'PRIVATE' ? 'Private' : 'Public'} · ${session.competition === 'FASTEST_FINISH' ? 'Fastest finish' : 'Completion only'}`}
        action={<SessionStatusBadge status={session.status} />} />
      <div className="grid gap-4 sm:gap-5">
        {session.status === 'CANCELLED' ? <p className="hunt-feedback">This session was cancelled.</p> :
          session.unlisted && <p className="hunt-feedback">This session was removed from Explore. Existing registrations stay active.</p>}

        <SessionMetrics metrics={[
          { label: 'Seats filled', value: `${session.registeredPlayers}/${session.capacity}` },
          { label: 'Awaiting review', value: session.queue.length },
          { label: session.format === 'TEAM' ? 'Teams finished' : 'Players finished', value: finished },
        ]} />

        <nav className="session-tabs" aria-label="Session tools">
          {views.map(({ id, label }) => (
            <Link key={id} href={`/live/${sessionId}?view=${id}`} className="session-tab"
              aria-current={id === current ? 'page' : undefined}>
              {label}
              {id === 'review' && session.queue.length > 0 &&
                <span className="rounded-full bg-accent px-1.5 py-0.5 text-xs font-semibold text-white"
                  aria-label={`${session.queue.length} awaiting review`}>{session.queue.length}</span>}
            </Link>
          ))}
        </nav>

        {current === 'setup' && <SessionSetup session={session} />}
        {current === 'review' && <ReviewQueue session={session} failed={reviewResult === 'error'} />}
        {current === 'roster' && <SessionRoster session={session} />}
        {current === 'activity' && <SessionActivity activity={session.activity} />}
        {current === 'results' && session.standings && <StandingsPanel standings={session.standings} />}
      </div>
    </>
  );
}

function SessionSetup({ session }: { session: HostedSessionSnapshot }) {
  const registration = !session.registrationOpen ? 'Closed'
    : session.registeredPlayers >= session.capacity ? 'Full' : 'Open';
  const dates = [
    { label: 'Kickoff', value: session.startsAt },
    { label: 'Play ends', value: session.endsAt },
    { label: 'Review ends', value: session.reviewEndsAt },
  ];
  return (
    <>
      <SectionPanel title="Session details">
        <dl className="section-body grid min-w-0 gap-4 text-sm sm:grid-cols-2">
          {dates.map(({ label, value }) => (
            <div key={label}>
              <dt className="mb-1 font-semibold">{label}</dt>
              <dd className="text-muted"><time dateTime={value}>{formatSessionDate(value)}</time></dd>
            </div>
          ))}
          <div>
            <dt className="mb-1 font-semibold">Registration</dt>
            <dd className="text-muted">{registration}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="mb-1 font-semibold">Meeting point</dt>
            <dd className="wrap-break-word whitespace-pre-wrap text-muted">{session.meetingPoint}</dd>
          </div>
        </dl>
      </SectionPanel>
      <SectionPanel title="Share with players">
        {session.registrationOpen ? (
          <div className="section-body grid gap-3 text-sm">
            <p>Players can paste the hunt key in Explore under <strong>Join with a hunt key</strong>.</p>
            {session.visibility === 'PRIVATE'
              ? <PrivateJoinKey sessionId={session.id} replace={replaceKey.bind(null, session.id)} />
              : <CopyCode label="Hunt key" value={session.id} />}
          </div>
        ) : <EmptyState>Registration is closed for this session.</EmptyState>}
      </SectionPanel>

      {session.photoChallenges.length > 0 && (
        <SectionPanel title="Reference photos">
          <div className="divide-y divide-line">
            {session.photoChallenges.map(({ id, title, referenceVersion }) => (
              <details className="px-4 py-3 text-sm sm:px-5" key={id}>
                <summary className="min-h-9 cursor-pointer content-center wrap-break-word font-medium">
                  {title}<span className="text-muted"> · {referenceVersion ? 'Saved' : 'No reference photo'}</span>
                </summary>
                {session.reviewOpen ? (
                  <div className="mt-3"><PhotoForm path={`sessions/${session.id}/reference-photos/${id}`} reference /></div>
                ) : <p className="mt-2 text-muted">Review is closed for this session.</p>}
              </details>
            ))}
          </div>
        </SectionPanel>
      )}
    </>
  );
}

function ReviewQueue({ session, failed }: { session: HostedSessionSnapshot; failed: boolean }) {
  return (
    <SectionPanel title="Review queue">
      {failed && (
        <p role="alert" className="hunt-feedback m-4">
          The decision could not be saved. Check whether the submission is still pending and include feedback when rejecting.
        </p>
      )}
      {session.status === 'CLOSED' && (
        <p className="px-4 pt-3 text-sm text-muted sm:px-5">
          {session.reviewOpen ? <>Review closes at <time dateTime={session.reviewEndsAt}>{formatSessionDate(session.reviewEndsAt)}</time>.</> :
            'The review period has ended.'}
        </p>
      )}
      {session.queue.length === 0 && <EmptyState>No submissions awaiting review.</EmptyState>}
      <div className="divide-y divide-line">
        {session.queue.map(item => {
          const reference = session.photoChallenges.find(challenge => challenge.id === item.challengeId)?.referenceVersion;
          return (
            <article key={`${item.runId}/${item.id}`} className="grid gap-4 p-4 sm:p-5">
              <header className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="wrap-break-word font-semibold">{item.challenge}</h3>
                  <p className="wrap-break-word text-sm text-muted">{item.player ?? 'Player'}{item.team && ` · ${item.team}`}</p>
                </div>
                <time dateTime={item.createdAt} className="text-sm text-muted">{time.format(new Date(item.createdAt))}</time>
              </header>
              {item.criteria && (
                <div className="rounded-control bg-surface p-3 text-sm">
                  <p className="font-semibold">Review criteria</p>
                  <p className="mt-1 wrap-break-word whitespace-pre-wrap text-muted">{item.criteria}</p>
                </div>
              )}
              {(item.hasPhoto || reference) && (
                <div className={`grid gap-3 ${item.hasPhoto && reference ? 'sm:grid-cols-2' : ''}`}>
                  {item.hasPhoto && (
                    <figure>
                      {/* Private evidence is served by the authenticated media route. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/game/challenge-runs/${item.runId}/attempts/${item.id}/photo`}
                        alt="Submitted photo evidence" className="max-h-80 w-full rounded-control bg-surface object-contain" />
                      <figcaption className="mt-1 text-xs text-muted">Submitted photo</figcaption>
                    </figure>
                  )}
                  {reference && (
                    <figure>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/game/sessions/${session.id}/reference-photos/${item.challengeId}?v=${reference}`}
                        alt="Gamemaster reference photo" className="max-h-80 w-full rounded-control bg-surface object-contain" />
                      <figcaption className="mt-1 text-xs text-muted">Reference photo</figcaption>
                    </figure>
                  )}
                </div>
              )}
              {item.answer && (
                <blockquote className="border-s-2 border-line ps-3 text-sm wrap-break-word whitespace-pre-wrap">{item.answer}</blockquote>
              )}
              <form action={review.bind(null, session.id, item.runId, item.id)} className="grid gap-3">
                <label className="grid gap-1.5 text-sm font-medium">
                  Rejection feedback
                  <textarea name="feedback" className="form-field min-h-20" maxLength={1000} />
                </label>
                <div className="flex flex-wrap gap-2">
                  <SubmitButton pendingLabel="Saving…" name="decision" value="approve">Approve</SubmitButton>
                  <SubmitButton pendingLabel="Saving…" name="decision" value="reject" className="button-secondary">Reject with feedback</SubmitButton>
                </div>
              </form>
            </article>
          );
        })}
      </div>
    </SectionPanel>
  );
}

function SessionRoster({ session }: { session: HostedSessionSnapshot }) {
  const teamSession = session.format === 'TEAM';
  const unassigned = teamSession ? session.registeredPlayers - session.roster.reduce((total, entry) => total + entry.members.length, 0) : 0;
  return (
    <SectionPanel title={teamSession ? 'Team roster' : 'Player roster'}>
      {unassigned > 0 && (
        <p className="px-4 pt-3 text-sm text-muted sm:px-5">
          {unassigned} registered {unassigned === 1 ? 'player is' : 'players are'} waiting to join a team.
        </p>
      )}
      {session.roster.length === 0 && <EmptyState>{teamSession ? 'No teams yet.' : 'No players registered yet.'}</EmptyState>}
      <ul className="divide-y divide-line">
        {session.roster.map(entry => (
          <li key={entry.id} className="grid gap-2 px-4 py-3 sm:px-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span className="min-w-0 wrap-break-word font-semibold">{entry.name}</span>
              <span className="shrink-0 text-muted tabular-nums">{entry.completed}/{session.total} challenges</span>
            </div>
            {teamSession && <p className="wrap-break-word text-sm text-muted">{entry.members.join(', ')}</p>}
            <progress aria-label={`Challenges completed by ${entry.name}`} className="hunt-progress"
              value={entry.completed} max={session.total} />
            <p className="wrap-break-word text-sm text-muted">{entry.challenge ?? (entry.started ? 'Complete' : 'Awaiting start')}</p>
          </li>
        ))}
      </ul>
    </SectionPanel>
  );
}

function SessionActivity({ activity }: { activity: HostedActivity[] }) {
  return (
    <SectionPanel title="Recent activity">
      {activity.length === 0 && <EmptyState>No submissions yet.</EmptyState>}
      <ul className="divide-y divide-line">
        {activity.map(item => {
          const timestamp = item.reviewedAt ?? item.createdAt;
          const { label, tone } = activityStatus[item.status];
          return (
            <li key={`${item.runId}/${item.id}`} className="grid gap-1.5 px-4 py-3 text-sm sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge tone={tone}>{label}</StatusBadge>
                <time dateTime={timestamp} className="text-sm text-muted">{formatSessionDate(timestamp)}</time>
              </div>
              <p className="wrap-break-word font-medium">{item.challenge}</p>
              <p className="wrap-break-word text-sm text-muted">{item.player ?? 'Player'}{item.team && ` · ${item.team}`}</p>
              {item.feedback && <p className="wrap-break-word whitespace-pre-wrap text-sm text-muted">{item.feedback}</p>}
            </li>
          );
        })}
      </ul>
    </SectionPanel>
  );
}
