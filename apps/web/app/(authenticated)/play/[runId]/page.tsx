import { randomUUID } from 'node:crypto';
import type { LocationSubmission, RunProgress } from '@questera/contracts';
import Image from 'next/image';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Waypoints } from 'lucide-react';
import { gameRequest } from '../../game-api';
import { LiveRefresh } from '../../live-refresh';
import { BackLink, PageHeading, SectionPanel, StatusBadge } from '../../page-ui';
import { SubmitButton } from '../../submit-button';
import { PhotoForm } from '../../photo-form';
import { LocationForm, type LocationResponse } from './location-form';
import { RefreshButton } from './refresh-button';
import { MapAdventure } from '../../map-adventure';

const challengeTypes = {
  STORY: 'Story',
  TEXT: 'Written answer',
  NUMERIC: 'Number answer',
  MULTIPLE_CHOICE: 'Multiple choice',
  PHOTO: 'Photo evidence',
  GPS: 'GPS checkpoint',
  CHOICE: 'Route choice',
  COMPOSITE: 'Composite evidence',
};

type ActiveClue = Extract<RunProgress, { challenge: object }>;

async function revealHint(runId: string, challengeId: string, index: number) {
  'use server';
  const response = await gameRequest(`challenge-runs/${encodeURIComponent(runId)}/hints`, { challengeId, index });
  redirect(`/play/${runId}?challengeId=${challengeId}${response.ok ? '' : '&feedback=hint-unavailable'}`);
}

async function submit(runId: string, id: string, challengeId: string, form: FormData) {
  'use server';
  const answer = form.get('answer');
  const path = `/play/${runId}`;
  const response = await gameRequest(`challenge-runs/${encodeURIComponent(runId)}/attempts`, {
    id, challengeId, ...(typeof answer === 'string' && { answer }),
  });
  if (!response.ok) redirect(`${path}?challengeId=${challengeId}&feedback=unavailable`);
  const { status }: { status: string } = await response.json();
  redirect(status === 'REJECTED' ? `${path}?challengeId=${challengeId}&feedback=retry` : path);
}

async function finish(runId: string) {
  'use server';
  const response = await gameRequest(`challenge-runs/${encodeURIComponent(runId)}/finish`, {});
  redirect(`/play/${runId}${response.ok ? '' : '?feedback=unavailable'}`);
}

function ChallengeNavigation({ progress, runId, selectedId }: { progress: RunProgress; runId: string; selectedId?: string }) {
  if (progress.cancelled || progress.completed) return null;
  return <section aria-label="Hunt challenges" className="mb-5 grid gap-3 rounded-card border border-line bg-surface p-4">
    <details className="challenge-navigation"><summary>Your challenges <span>{progress.verified} verified</span></summary>
    <p className="my-3 text-sm text-muted">{progress.verified} of {progress.total} challenges verified. Other routes stay hidden.</p>
    <ul className="grid gap-2">
      {progress.challenges.map(item => <li key={item.id} className="flex items-center justify-between gap-3">
        {item.status === 'COMPLETED' ? <span className="min-w-0 wrap-break-word text-sm">{item.title}</span> : <Link className="flex min-h-11 min-w-0 flex-1 items-center wrap-break-word text-sm font-medium text-accent underline underline-offset-4"
          aria-current={selectedId === item.id ? 'step' : undefined} href={`/play/${runId}?challengeId=${item.id}`}>{item.title}</Link>}
        <span className="shrink-0 text-xs text-muted">{item.status === 'COMPLETED' ? 'Verified' : item.status === 'PENDING_REVIEW' ? 'In review' : item.optional ? 'Optional' : 'Required'}</span>
      </li>)}
    </ul>
    </details>
    {progress.canFinish && !progress.closed && <FinishHunt runId={runId} />}
  </section>;
}

function FinishHunt({ runId }: { runId: string }) {
  return <form action={finish.bind(null, runId)} className="grid justify-items-start gap-2">
    <p className="text-sm text-muted">All required challenges are verified. Finish now or complete remaining optional challenges for more points. Finishing closes submissions for the whole team.</p>
    <SubmitButton className="button" pendingLabel="Finishing…">Finish hunt</SubmitButton>
  </form>;
}

function HuntProgress({ verified, total }: { verified: number; total: number }) {
  return <div className="hunt-trail">
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <span className="hunt-trail-label"><Waypoints aria-hidden="true" /> Hunt progress</span>
      <span className="text-sm font-semibold">{verified} of {total} verified</span>
    </div>
    <progress aria-label="Challenges completed" className="hunt-progress" value={verified} max={total} />
  </div>;
}

async function submitLocation(runId: string, submission: LocationSubmission): Promise<LocationResponse> {
  'use server';
  let response: Response;
  try {
    response = await gameRequest(`challenge-runs/${encodeURIComponent(runId)}/location`, submission);
  } catch (error) {
    if (error instanceof TypeError || (error instanceof DOMException && error.name === 'TimeoutError')) {
      // A timeout may have happened after the API committed. Replay the same attempt.
      return 'RETRY';
    }
    throw error;
  }
  if (response.status === 429) return 'RATE_LIMITED';
  if (response.status === 409) return 'CONFLICT';
  if (!response.ok) return 'UNAVAILABLE';
  const { result }: { result: LocationResponse } = await response.json();
  return result;
}

export default async function PlayPage({ params, searchParams }: {
  params: Promise<{ runId: string }>;
  searchParams: Promise<{ feedback?: string; challengeId?: string }>;
}) {
  const { runId } = await params;
  const { feedback, challengeId } = await searchParams;
  const response = await gameRequest(`challenge-runs/${encodeURIComponent(runId)}${challengeId ? `?challengeId=${encodeURIComponent(challengeId)}` : ''}`);
  if (response.status === 400 || response.status === 404) notFound();
  if (!response.ok) throw new Error('Unable to load this hunt.');
  const progress: RunProgress = await response.json();
  if (progress.cancelled) {
    return (
      <div className="mx-auto max-w-2xl">
        <BackLink href="/my-hunts">My Hunts</BackLink>
        <PageHeading title={progress.title} />
        <p className="hunt-feedback">This session was cancelled.</p>
      </div>
    );
  }
  if (progress.format === 'MAP_ADVENTURE') {
    const { challenge } = progress;
    return <div className="mx-auto grid max-w-5xl gap-4">
      <LiveRefresh path={`challenge-runs/${runId}`} challengeId={challengeId} />
      <div>
        <BackLink href="/my-hunts">My Hunts</BackLink>
        <PageHeading title={progress.title} />
      </div>
      <MapAdventure config={{
        apiKey: process.env.GOOGLE_MAPS_BROWSER_KEY?.trim(), mapId: process.env.GOOGLE_MAPS_MAP_ID?.trim(),
      }} stops={progress.revealedStops} clue={challenge ?? undefined} requested={challengeId} runId={runId}>
        {progress.challenge && <ChallengePanel key={progress.challenge.id} {...{ progress, runId, feedback }} />}
      </MapAdventure>
      {progress.completed ? <section className="section-panel grid justify-items-start gap-3 p-4">
        <h2 className="section-heading">Hunt complete</h2>
        <p>{progress.verified} challenges verified.</p>
        <Link className="button" href="/my-hunts">View My Hunts</Link>
      </section> : <>
        <HuntProgress verified={progress.verified} total={progress.total} />
        {progress.closed && <p className="hunt-feedback">The session has closed.</p>}
        {progress.canFinish && !progress.closed && <FinishHunt runId={runId} />}
      </>}
    </div>;
  }
  if (progress.completed) {
    return (
      <div className="mx-auto max-w-2xl">
        <LiveRefresh path={`challenge-runs/${runId}`} challengeId={challengeId} />
        <BackLink href="/my-hunts">My Hunts</BackLink>
        <PageHeading title={progress.title} />
        <section className="hunt-finish">
          <Image src="/illustrations/finish-flag.webp" alt="" width={880} height={496} loading="eager" unoptimized />
          <div className="grid justify-items-center gap-3 px-5 py-8 text-center sm:py-10">
            <h2 className="section-heading">Hunt complete</h2>
            <p className="text-muted">{progress.verified} challenges verified. Your chosen route is complete.</p>
            <Link className="button mt-3" href="/my-hunts">View My Hunts</Link>
          </div>
        </section>
      </div>
    );
  }

  const { challenge, verified, total } = progress;
  if (!challenge) return <div className="mx-auto max-w-2xl">
    <LiveRefresh path={`challenge-runs/${runId}`} challengeId={challengeId} />
    <BackLink href="/my-hunts">My Hunts</BackLink>
    <PageHeading title={progress.title} />
    <ChallengeNavigation {...{ progress, runId }} />
    <p className="hunt-feedback">{progress.closed ? 'The session has closed.' : 'No challenges are currently available.'}</p>
  </div>;
  return (
    <div className="mx-auto max-w-2xl">
      <LiveRefresh path={`challenge-runs/${runId}`} challengeId={challengeId} />
      <BackLink href="/my-hunts">My Hunts</BackLink>
      <PageHeading title={progress.title} />

      <HuntProgress {...{ verified, total }} />
      <ChallengeNavigation {...{ progress, runId }} selectedId={challenge.id} />
      {progress.challenge && <ChallengePanel key={challenge.id} {...{ progress, runId, feedback }} />}
    </div>
  );
}

function ChallengePanel({ progress, runId, feedback }: { progress: ActiveClue; runId: string; feedback?: string }) {
  const { challenge } = progress;
  return (
      <SectionPanel title={challenge.title} className="current-challenge">
        <div className="section-body grid gap-5 sm:py-6">
          <div className="grid gap-3">
            <div className="flex flex-wrap gap-2">
              <StatusBadge tone="accent">{challengeTypes[challenge.type]}</StatusBadge>
              <StatusBadge>{challenge.optional ? 'Optional' : 'Required'}</StatusBadge>
            </div>
            {challenge.type === 'CHOICE' && <p className="text-sm text-muted">Your choice permanently selects this route for the whole team.</p>}
            {challenge.type === 'COMPOSITE' && <div className="grid gap-2">
              <p className="text-sm font-medium">Evidence condition: {challenge.evidenceMode}{challenge.evidenceMode === 'N_OF_M' ? ` (${challenge.evidenceCount}, capped to the selected route)` : ''}</p>
              <ul className="grid gap-1 wrap-break-word text-sm">{challenge.evidence.map(item => <li key={item.id}>{item.completed ? '✓' : '○'} {item.title}</li>)}</ul>
            </div>}
            <p className="wrap-break-word whitespace-pre-wrap leading-relaxed">{challenge.instructions}</p>
          </div>
          {(feedback === 'retry' || (progress.format === 'MAP_ADVENTURE' && progress.incorrectAnswer)) && challenge.type !== 'GPS' && <p role="status" className="hunt-feedback">Try another answer.</p>}
          {feedback === 'unavailable' && (
            <p role="alert" className="hunt-feedback">The submission could not be accepted. Check the session status and try again.</p>
          )}
          {feedback === 'hint-unavailable' && <p role="alert" className="hunt-feedback">The hint could not be revealed. Check the session status and try again.</p>}
          {progress.hints.total > 0 && <section aria-label="Challenge hints" className="grid gap-3 rounded-xl border border-line p-4">
            <h3 className="font-semibold">Hints</h3>
            {progress.hints.revealed.map((hint, index) => <div key={index} className="grid gap-1">
              <p className="text-sm font-medium text-muted">Hint {index + 1}</p>
              <p className="wrap-break-word whitespace-pre-wrap">{hint}</p>
            </div>)}
            {progress.hints.revealed.length < progress.hints.total && !progress.closed && !progress.attempts.exhausted && <form
              action={revealHint.bind(null, runId, challenge.id, progress.hints.revealed.length)}>
              <SubmitButton className="button-secondary" pendingLabel="Revealing…">Reveal hint {progress.hints.revealed.length + 1} of {progress.hints.total}</SubmitButton>
            </form>}
          </section>}
          {!['STORY', 'CHOICE', 'COMPOSITE'].includes(challenge.type) && <p className="text-sm text-muted">
            {progress.attempts.remaining === null ? `${progress.attempts.used} attempts used · Unlimited attempts` : `${progress.attempts.remaining} attempts remaining`}
          </p>}
          {progress.rejectionFeedback && (
            <div role="status" className="hunt-feedback">
              <p className="font-semibold">Gamemaster feedback</p>
              <p className="mt-1 wrap-break-word whitespace-pre-wrap">{progress.rejectionFeedback}</p>
            </div>
          )}
          {progress.pendingAttemptId ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface p-3">
              <p role="status"><StatusBadge tone="warning">Waiting for Gamemaster review</StatusBadge></p>
              <RefreshButton />
            </div>
          ) : progress.closed ? <p className="hunt-feedback">{progress.reviewExpired ? 'The review period ended before this submission was decided.' : 'The session has closed.'}</p> :
            progress.attempts.exhausted ? <p role="status" className="hunt-feedback">No attempts remain for this challenge. Your progress is saved.</p> :
            progress.attempts.retryBlocked && progress.attempts.retryAt ? <div className="grid justify-items-start gap-3">
              <p role="status" className="hunt-feedback">You can try again after <time dateTime={progress.attempts.retryAt}>
                {new Date(progress.attempts.retryAt).toLocaleTimeString('en-GB', { timeZone: 'UTC' })} UTC
              </time>.</p>
              <RefreshButton />
            </div> :
            challenge.type === 'COMPOSITE' ? <p role="status" className="hunt-feedback">This challenge verifies automatically when the evidence condition above is met.</p> :
            challenge.type === 'PHOTO' ? (
              <PhotoForm key={`${challenge.id}/${progress.rejectedAttemptId ?? ''}`} path={`challenge-runs/${runId}/photos/${challenge.id}`} />
            ) : challenge.type === 'GPS' ? (
              <LocationForm key={challenge.id} challengeId={challenge.id} submit={submitLocation.bind(null, runId)} />
            ) : (
              <form className="grid gap-4" action={submit.bind(null, runId, randomUUID(), challenge.id)}>
                {challenge.type === 'MULTIPLE_CHOICE' || challenge.type === 'CHOICE' ? (
                  <fieldset className="grid min-w-0 gap-2">
                    <legend className="mb-2 text-sm font-medium">Choose an answer</legend>
                    {challenge.options.map(option => (
                      <label key={option} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-line px-3 py-2 has-checked:border-accent has-checked:bg-tint">
                        <input name="answer" type="radio" value={option} required className="shrink-0 accent-accent" />
                        <span className="min-w-0 wrap-break-word">{option}</span>
                      </label>
                    ))}
                  </fieldset>
                ) : challenge.type !== 'STORY' && (
                  <label className="grid gap-2 text-sm font-medium">
                    Your answer
                    <input className="form-field text-base font-normal" name="answer" inputMode={challenge.type === 'NUMERIC' ? 'decimal' : 'text'} maxLength={500} required />
                  </label>
                )}
                <SubmitButton pendingLabel="Submitting…" className="button sm:justify-self-start">
                  {challenge.type === 'STORY' ? 'Continue' : challenge.type === 'CHOICE' ? 'Choose route' : 'Submit answer'}
                </SubmitButton>
              </form>
            )}
        </div>
      </SectionPanel>
  );
}
