import { randomUUID } from 'node:crypto';
import type { LocationSubmission } from '@questera/contracts';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { gameRequest } from '../../game-api';
import { LiveRefresh } from '../../live-refresh';
import { PageHeading, SectionPanel, StatusBadge } from '../../page-ui';
import { PhotoForm } from '../../photo-form';
import { LocationForm, type LocationResponse } from './location-form';
import { RefreshButton } from './refresh-button';

const challengeTypes = {
  STORY: 'Story',
  TEXT: 'Written answer',
  NUMERIC: 'Number answer',
  MULTIPLE_CHOICE: 'Multiple choice',
  PHOTO: 'Photo evidence',
  GPS: 'GPS checkpoint',
};

type Progress = { title: string; total: number } & (
  { cancelled: true } |
  { cancelled: false; completed: true } |
  { cancelled: false; completed: false; position: number; closed: boolean; reviewExpired: boolean;
    pendingAttemptId: string | null; rejectionFeedback: string | null; rejectedAttemptId: string | null;
    challenge: { id: string; title: string; instructions: string; type: keyof typeof challengeTypes; options: string[] } }
);

async function submit(runId: string, id: string, challengeId: string, form: FormData) {
  'use server';
  const answer = form.get('answer');
  const path = `/play/${runId}`;
  const response = await gameRequest(`challenge-runs/${encodeURIComponent(runId)}/attempts`, {
    id, challengeId, ...(typeof answer === 'string' && { answer }),
  });
  if (!response.ok) redirect(`${path}?feedback=unavailable`);
  const { status }: { status: string } = await response.json();
  redirect(status === 'REJECTED' ? `${path}?feedback=retry` : path);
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
  searchParams: Promise<{ feedback?: string }>;
}) {
  const { runId } = await params;
  const response = await gameRequest(`challenge-runs/${encodeURIComponent(runId)}`);
  if (response.status === 400 || response.status === 404) notFound();
  if (!response.ok) throw new Error('Unable to load this hunt.');
  const progress: Progress = await response.json();
  const { feedback } = await searchParams;
  if (progress.cancelled) {
    return (
      <div className="mx-auto max-w-2xl">
        <BackToHunts />
        <PageHeading title={progress.title} />
        <p className="hunt-feedback">This session was cancelled.</p>
      </div>
    );
  }
  if (progress.completed) {
    return (
      <div className="mx-auto max-w-2xl">
        <LiveRefresh path={`challenge-runs/${runId}`} />
        <BackToHunts />
        <PageHeading title={progress.title} />
        <div className="overflow-hidden rounded-card border border-line bg-surface">
          <section className="grid justify-items-center gap-3 px-5 py-10 text-center sm:py-14">
            <span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-blush text-2xl font-semibold text-accent">✓</span>
            <h2 className="text-3xl font-semibold tracking-tight">Hunt complete</h2>
            <p className="text-muted">{progress.total} of {progress.total} challenges completed.</p>
            <Link className="button mt-3" href="/my-hunts">View My Hunts</Link>
          </section>
        </div>
      </div>
    );
  }

  const { challenge, position, total } = progress;
  return (
    <div className="mx-auto max-w-2xl">
      <LiveRefresh path={`challenge-runs/${runId}`} />
      <BackToHunts />
      <PageHeading title={progress.title} />

      <div className="mb-4 rounded-card border border-line bg-surface px-4 py-3 sm:mb-5 sm:px-6 sm:py-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
          <span className="font-semibold">Challenge {position + 1} of {total}</span>
          <StatusBadge tone="accent">{position} completed</StatusBadge>
        </div>
        <progress aria-label="Challenges completed"
          className="hunt-progress"
          value={position} max={total} />
      </div>

      <SectionPanel title={challenge.title}>
        <div className="section-body grid gap-5 sm:py-6">
          <div className="grid gap-3">
            <StatusBadge>{challengeTypes[challenge.type]}</StatusBadge>
            <p className="wrap-break-word whitespace-pre-wrap leading-relaxed">{challenge.instructions}</p>
          </div>
          {feedback === 'retry' && challenge.type !== 'GPS' && <p role="status" className="hunt-feedback">Try another answer.</p>}
          {feedback === 'unavailable' && (
            <p role="alert" className="hunt-feedback">The submission could not be accepted. Check the session status and try again.</p>
          )}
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
            challenge.type === 'PHOTO' ? (
              <PhotoForm key={`${challenge.id}/${progress.rejectedAttemptId ?? ''}`} path={`challenge-runs/${runId}/photos/${challenge.id}`} />
            ) : challenge.type === 'GPS' ? (
              <LocationForm key={challenge.id} challengeId={challenge.id} submit={submitLocation.bind(null, runId)} />
            ) : (
              <form className="grid gap-4" action={submit.bind(null, runId, randomUUID(), challenge.id)}>
                {challenge.type === 'MULTIPLE_CHOICE' ? (
                  <fieldset className="grid min-w-0 gap-2">
                    <legend className="mb-2 text-sm font-medium">Choose an answer</legend>
                    {challenge.options.map(option => (
                      <label key={option} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-line px-3 py-2 has-checked:border-accent has-checked:bg-blush">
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
                <button className="button sm:justify-self-start">{challenge.type === 'STORY' ? 'Continue' : 'Submit answer'}</button>
              </form>
            )}
        </div>
      </SectionPanel>
    </div>
  );
}

function BackToHunts() {
  return (
    <Link href="/my-hunts" className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted hover:text-accent">
      <span aria-hidden="true">←</span> My Hunts
    </Link>
  );
}
