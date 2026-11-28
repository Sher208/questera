import Link from 'next/link';
import type { Participation, SessionStatus, Standings } from '@questera/contracts';
import { notFound, redirect } from 'next/navigation';
import { gameRequest } from '../../game-api';
import { PhotoForm } from '../../photo-form';
import { LiveRefresh } from '../../live-refresh';
import { EmptyState, PageHeading, SectionPanel, StatusBadge } from '../../page-ui';
import { formatSessionDate, StandingsPanel } from '../../standings';

type Activity = {
  id: string; runId: string; player: string | null; team?: string; challenge?: string; status: string;
  createdAt: string; reviewedAt: string | null; feedback: string | null;
};
type Snapshot = {
  title: string;
  total: number;
  format: Participation;
  status: SessionStatus;
  registeredPlayers: number;
  unlisted: boolean;
  reviewEndsAt: string;
  reviewOpen: boolean;
  standings: Standings | null;
  roster: { id: string; name: string; members: string[]; started: boolean; completed: number; challenge?: string }[];
  photoChallenges: { id: string; title: string; referenceVersion?: string }[];
  queue: (Activity & { challengeId: string; criteria?: string; hasPhoto: boolean; answer: string | null })[];
  activity: Activity[];
};

async function review(sessionId: string, runId: string, attemptId: string, form: FormData) {
  'use server';
  const decision = form.get('decision');
  const path = `/live/${sessionId}`;
  if (decision !== 'approve' && decision !== 'reject') redirect(`${path}?review=error`);
  const response = await gameRequest(`challenge-runs/${runId}/attempts/${attemptId}/review`, {
    approved: decision === 'approve', feedback: form.get('feedback'),
  });
  redirect(response.ok ? path : `${path}?review=error`);
}

export default async function SessionLivePage({ params, searchParams }: {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<{ review?: string }>;
}) {
  const { sessionId } = await params;
  const response = await gameRequest(`sessions/${encodeURIComponent(sessionId)}/live`);
  if ([400, 404].includes(response.status)) notFound();
  if (!response.ok) throw new Error('Unable to load this session.');
  const snapshot: Snapshot = await response.json();
  const { review: result } = await searchParams;
  const time = new Intl.DateTimeFormat('en-IN', { timeStyle: 'short', timeZone: 'Asia/Kolkata' });
  const completed = snapshot.roster.filter(entry => entry.started && entry.completed >= snapshot.total).length;
  const teamSession = snapshot.format === 'TEAM';
  const stats = [
    { label: 'Awaiting review', value: snapshot.queue.length, accent: snapshot.queue.length > 0 },
    { label: 'Registered players', value: snapshot.registeredPlayers },
    { label: teamSession ? 'Teams finished' : 'Players finished', value: completed },
  ];

  return (
    <>
      <LiveRefresh path={`sessions/${sessionId}`} />
      <Link href="/live" className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted hover:text-accent">
        <span aria-hidden="true">←</span> All live sessions
      </Link>
      <PageHeading title={snapshot.title} />
      {snapshot.status === 'CANCELLED' ? <p className="hunt-feedback mb-4">This session was cancelled.</p> :
        snapshot.unlisted && <p className="hunt-feedback mb-4">This session was removed from Explore. Existing registrations remain active.</p>}

      <dl className="mb-6 grid grid-cols-3 divide-x divide-line overflow-hidden rounded-card border border-line bg-surface sm:mb-8">
        {stats.map(stat => (
          <div key={stat.label} className="flex flex-col-reverse gap-1 px-3 py-4 sm:px-6 sm:py-5">
            <dt className="text-xs leading-snug text-muted sm:text-sm">{stat.label}</dt>
            <dd className={`text-2xl leading-none font-semibold tracking-tight tabular-nums sm:text-3xl ${stat.accent ? 'text-accent' : ''}`}>{stat.value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <SectionPanel title="Review queue">
          {result === 'error' && (
            <p role="alert" className="m-4 rounded-xl bg-blush p-3 text-sm text-accent">
              The decision could not be saved. Check whether the submission is still pending and include feedback when rejecting.
            </p>
          )}
          {snapshot.status === 'CLOSED' && (
            <p className="px-4 pt-3 text-sm text-muted sm:px-6">
              {snapshot.reviewOpen ? <>Review closes at <time dateTime={snapshot.reviewEndsAt}>{formatSessionDate(snapshot.reviewEndsAt)}</time>.</> :
                'The review period has ended.'}
            </p>
          )}
          {snapshot.queue.length === 0 && <EmptyState>No submissions awaiting review.</EmptyState>}
          <div className="divide-y divide-line">
            {snapshot.queue.map(item => {
              const reference = snapshot.photoChallenges.find(challenge => challenge.id === item.challengeId)?.referenceVersion;
              return (
                <article key={`${item.runId}/${item.id}`} className="grid gap-4 p-4 sm:p-6">
                  <header className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="wrap-break-word font-semibold">{item.challenge}</h3>
                      <p className="wrap-break-word text-sm text-muted">{item.player ?? 'Player'}{item.team && ` · ${item.team}`}</p>
                    </div>
                    <time dateTime={item.createdAt} className="text-xs text-muted">{time.format(new Date(item.createdAt))}</time>
                  </header>
                  {item.criteria && (
                    <div className="rounded-xl bg-surface p-3 text-sm">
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
                            alt="Submitted photo evidence" className="max-h-80 w-full rounded-xl bg-surface object-contain" />
                          <figcaption className="mt-1 text-xs text-muted">Submitted photo</figcaption>
                        </figure>
                      )}
                      {reference && (
                        <figure>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={`/game/sessions/${sessionId}/reference-photos/${item.challengeId}?v=${reference}`}
                            alt="Gamemaster reference photo" className="max-h-80 w-full rounded-xl bg-surface object-contain" />
                          <figcaption className="mt-1 text-xs text-muted">Reference photo</figcaption>
                        </figure>
                      )}
                    </div>
                  )}
                  {item.answer && (
                    <blockquote className="border-s-2 border-line ps-3 text-sm wrap-break-word whitespace-pre-wrap">{item.answer}</blockquote>
                  )}
                  <form action={review.bind(null, sessionId, item.runId, item.id)} className="grid gap-3">
                    <label className="grid gap-1.5 text-sm font-medium">
                      Rejection feedback
                      <textarea name="feedback" className="form-field min-h-20 font-normal" maxLength={1000} />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button className="button" name="decision" value="approve">Approve</button>
                      <button className="button-secondary" name="decision" value="reject">Reject with feedback</button>
                    </div>
                  </form>
                </article>
              );
            })}
          </div>
        </SectionPanel>

        <div className="grid min-w-0 gap-5">
          <SectionPanel title={teamSession ? 'Team progress' : 'Player progress'}>
            {snapshot.roster.length === 0 && <EmptyState>{teamSession ? 'No teams yet.' : 'No players registered yet.'}</EmptyState>}
            <ul className="divide-y divide-line">
              {snapshot.roster.map(entry => (
                <li key={entry.id} className="grid gap-2 px-4 py-3 sm:px-5">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 wrap-break-word font-semibold">{entry.name}</span>
                    <span className="shrink-0 text-muted tabular-nums">{entry.completed}/{snapshot.total}</span>
                  </div>
                  {teamSession && <p className="wrap-break-word text-xs text-muted">{entry.members.join(', ')}</p>}
                  <progress aria-label={`Challenges completed by ${entry.name}`}
                    className="hunt-progress"
                    value={entry.completed} max={snapshot.total} />
                  <p className="wrap-break-word text-xs text-muted">{entry.challenge ?? (entry.started ? 'Complete' : 'Awaiting start')}</p>
                </li>
              ))}
            </ul>
          </SectionPanel>

          {snapshot.standings && <StandingsPanel standings={snapshot.standings} />}

          <SectionPanel title="Recent activity">
            {snapshot.activity.length === 0 && <EmptyState>No submissions yet.</EmptyState>}
            <ul className="divide-y divide-line">
              {snapshot.activity.map(item => {
                const timestamp = item.reviewedAt ?? item.createdAt;
                const status = item.status === 'APPROVED' ? 'Approved' : item.status === 'REJECTED' ? 'Rejected' :
                  item.status === 'EXPIRED' ? 'Review closed' : 'Pending';
                const tone = item.status === 'APPROVED' ? 'success' : item.status === 'REJECTED' ? 'accent' : 'warning';
                return (
                  <li key={`${item.runId}/${item.id}`} className="grid gap-1.5 px-4 py-3 text-sm sm:px-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StatusBadge tone={tone}>{status}</StatusBadge>
                      <time dateTime={timestamp} className="text-xs text-muted">{time.format(new Date(timestamp))}</time>
                    </div>
                    <p className="wrap-break-word font-medium">{item.challenge}</p>
                    <p className="wrap-break-word text-xs text-muted">{item.player ?? 'Player'}{item.team && ` · ${item.team}`}</p>
                    {item.feedback && <p className="wrap-break-word whitespace-pre-wrap text-sm text-muted">{item.feedback}</p>}
                  </li>
                );
              })}
            </ul>
          </SectionPanel>

          {snapshot.photoChallenges.length > 0 && (
            <SectionPanel title="Reference photos">
              <div className="divide-y divide-line">
                {snapshot.photoChallenges.map(challenge => (
                  <details className="px-4 py-3 text-sm sm:px-5" key={challenge.id}>
                    <summary className="cursor-pointer wrap-break-word font-medium">
                      {challenge.title}{challenge.referenceVersion && <span className="text-muted"> · Reference saved</span>}
                    </summary>
                    <div className="mt-3"><PhotoForm path={`sessions/${sessionId}/reference-photos/${challenge.id}`} reference /></div>
                  </details>
                ))}
              </div>
            </SectionPanel>
          )}
        </div>
      </div>
    </>
  );
}
