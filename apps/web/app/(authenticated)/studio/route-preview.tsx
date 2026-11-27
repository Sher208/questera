import { nextChallengeId, playerChallenge, type Challenge } from '@questera/contracts';
import { useState } from 'react';

export function RoutePreview({ challenges }: { challenges: Challenge[] }) {
  const [progress, setProgress] = useState<{ id: string | null; reason: string }>();
  const [error, setError] = useState('');
  const current = progress ? challenges.find(({ id }) => id === progress.id) : challenges[0];
  const challenge = current && playerChallenge(current);

  function advance(choice?: string) {
    if (!current) return;
    if (current.type === 'ROUTE_CHOICE') {
      const [first, second] = current.routes ?? [];
      if (first?.label.trim().toLowerCase() === second?.label.trim().toLowerCase()) {
        setError('Enter two different route labels in Challenges.');
        return;
      }
    }
    const next = nextChallengeId(challenges, current, choice);
    const index = challenges.findIndex(({ id }) => id === current.id);
    if ((next && challenges.findIndex(({ id }) => id === next) <= index) || (current.type === 'ROUTE_CHOICE' && (!next || !choice?.trim()))) {
      setError(current.type === 'ROUTE_CHOICE'
        ? 'Set a label and a later destination for this route in Challenges.'
        : 'Choose a later destination in Challenges.');
      return;
    }
    setError('');
    setProgress({ id: next ?? null, reason: choice ? `Player chose ${choice}.` : 'Previous challenge completed.' });
  }

  return (
    <section className="studio-preview-challenge" aria-labelledby="route-preview-heading">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h4 id="route-preview-heading" className="font-semibold">Route preview</h4>
        {progress && <button type="button" className="studio-text-action" onClick={() => { setProgress(undefined); setError(''); }}>Restart preview</button>}
      </div>
      <div aria-live="polite" className="grid gap-2">
        <p className="text-sm text-muted">{progress?.reason ?? 'Start of the hunt.'}</p>
        <h5 className="font-semibold">{challenge ? challenge.title || 'Untitled challenge' : 'Hunt complete'}</h5>
        {challenge && <p className="whitespace-pre-wrap wrap-break-word">{challenge.instructions}</p>}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-accent">{error}</p>}
      {challenge && (
        <div className="mt-3 flex flex-wrap gap-2">
          {challenge.type === 'ROUTE_CHOICE' ? (
            challenge.options.length ? challenge.options.map((choice, index) => (
              <button key={index} type="button" className="button-secondary" onClick={() => advance(choice)}>
                {choice.trim() || `Unlabeled route ${index + 1}`}
              </button>
            )) : <p className="text-sm text-muted">Add route labels and destinations in Challenges.</p>
          ) : <button type="button" className="button-secondary" onClick={() => advance()}>Simulate completion</button>}
        </div>
      )}
    </section>
  );
}
