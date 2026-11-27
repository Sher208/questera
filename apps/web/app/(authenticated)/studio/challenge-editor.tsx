import { verificationModes, type Challenge } from '@questera/contracts';
import type { SetStateAction } from 'react';
import { CheckpointEditor } from './checkpoint-editor';

const types = {
  PHOTO: 'Photo', TEXT: 'Text', NUMERIC: 'Number', MULTIPLE_CHOICE: 'Multiple choice',
  STORY: 'Story card', GPS: 'GPS checkpoint', ROUTE_CHOICE: 'Route choice',
} satisfies Record<Challenge['type'], string>;
const modes = { MANUAL: 'Manual review', AUTOMATIC: 'Automatic', ON_SUBMISSION: 'Approve on submission' };

export function ChallengeEditor({ item, index, challenges, mapsKey, change, move, remove }: {
  item: Challenge;
  index: number;
  challenges: Challenge[];
  mapsKey?: string;
  change: (item: SetStateAction<Challenge>) => void;
  move: (offset: number) => void;
  remove: () => void;
}) {
  const destinations = challenges.slice(index + 1);
  const showNext = item.nextChallengeId || (destinations.length > 0 && challenges.some(({ type }) => type === 'ROUTE_CHOICE'));

  function destinationOptions(selected?: string) {
    const staleIndex = selected && !destinations.some(({ id }) => id === selected)
      ? challenges.findIndex(({ id }) => id === selected) : undefined;
    return <>
      {staleIndex !== undefined && (
        <option value={selected} disabled>{staleIndex === -1 ? 'Destination removed' : `Challenge ${staleIndex + 1} is no longer later in the list`}</option>
      )}
      {destinations.map(({ id, title }, offset) => <option key={id} value={id}>{index + offset + 2}. {title || 'Untitled challenge'}</option>)}
    </>;
  }

  return (
    <fieldset id={`challenge-${item.id}`} tabIndex={-1} className="studio-fields studio-challenge">
      <legend>Challenge {index + 1}</legend>
      <label>Title<input maxLength={120} value={item.title} onChange={(event) => change({ ...item, title: event.target.value })} /></label>
      <label>Instructions<textarea maxLength={4000} value={item.instructions} onChange={(event) => change({ ...item, instructions: event.target.value })} /></label>
      <label>Input type
        <select value={item.type} onChange={(event) => {
          const type = event.target.value as Challenge['type'];
          change({ ...item, type, mode: verificationModes(type)[0], answer: '', criteria: '', tolerance: 0,
            checkpoint: undefined, options: type === 'MULTIPLE_CHOICE' ? ['', ''] : [],
            nextChallengeId: type === 'ROUTE_CHOICE' ? undefined : item.nextChallengeId,
            routes: type === 'ROUTE_CHOICE' ? [{ label: '' }, { label: '' }] : undefined });
        }}>
          {Object.entries(types).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {item.type !== 'ROUTE_CHOICE' && <label>Verification
        <select value={item.mode} onChange={(event) => change({ ...item, mode: event.target.value as Challenge['mode'], answer: '', criteria: '', tolerance: 0 })}>
          {verificationModes(item.type).map((mode) => <option key={mode} value={mode}>{modes[mode]}</option>)}
        </select>
      </label>}
      {item.mode === 'MANUAL' && <label>Private review criteria<textarea maxLength={2000} value={item.criteria} onChange={(event) => change({ ...item, criteria: event.target.value })} /></label>}
      {item.type === 'GPS' && <CheckpointEditor checkpoint={item.checkpoint} mapsKey={mapsKey}
        change={(patch) => change((current) => current.type === 'GPS'
          ? { ...current, checkpoint: { ...current.checkpoint, ...patch } }
          : current)} />}
      {item.mode === 'AUTOMATIC' && item.type !== 'MULTIPLE_CHOICE' && item.type !== 'GPS' && (
        <label>Private expected answer<input maxLength={500} value={item.answer} type={item.type === 'NUMERIC' ? 'number' : 'text'} step="any" onChange={(event) => change({ ...item, answer: event.target.value })} /></label>
      )}
      {item.type === 'NUMERIC' && item.mode === 'AUTOMATIC' && (
        <label>Allowed tolerance<input type="number" min={0} max={1e9} step="any" value={item.tolerance} onChange={(event) => change({ ...item, tolerance: Number(event.target.value) })} /></label>
      )}
      {item.type === 'MULTIPLE_CHOICE' && (
        <div className="studio-fields">
          {item.options.map((option, optionIndex) => (
            <div key={optionIndex} className="flex items-end gap-2">
              <label className="flex-1">Choice {optionIndex + 1}
                <input maxLength={200} value={option} onChange={(event) => change({
                  ...item,
                  options: item.options.map((value, i) => i === optionIndex ? event.target.value : value),
                  answer: option && item.answer === option ? event.target.value : item.answer,
                })} />
              </label>
              <button className="studio-text-action" type="button" disabled={item.options.length <= 2} aria-label={`Remove choice ${optionIndex + 1}`} onClick={() => change({
                ...item, options: item.options.filter((_, i) => i !== optionIndex), answer: item.answer === option ? '' : item.answer,
              })}>Remove</button>
            </div>
          ))}
          <button className="studio-text-action justify-self-start" type="button" disabled={item.options.length >= 8} onClick={() => change({ ...item, options: [...item.options, ''] })}>Add choice</button>
          <label>Private correct choice
            <select value={item.answer} onChange={(event) => change({ ...item, answer: event.target.value })}>
              <option value="">Select a choice</option>
              {[...new Set(item.options.filter(Boolean))].map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>
        </div>
      )}
      {item.type === 'ROUTE_CHOICE' ? (
        <div className="studio-fields">
          <p className="text-sm text-muted">Players choose one route. Set where each route begins.</p>
          {([0, 1] as const).map((routeIndex) => {
            const routes = item.routes ?? [{ label: '' }, { label: '' }];
            const route = routes[routeIndex];
            function updateRoute(update: Partial<typeof route>) {
              const updated: NonNullable<Challenge['routes']> = [...routes];
              updated[routeIndex] = { ...route, ...update };
              change({ ...item, routes: updated });
            }
            return (
              <div key={routeIndex} className="grid gap-2 sm:grid-cols-2">
                <label>Route {routeIndex + 1} label
                  <input maxLength={200} value={route.label} onChange={(event) => updateRoute({ label: event.target.value })} />
                </label>
                <label>Route {routeIndex + 1} destination
                  <select value={route.nextChallengeId ?? ''} onChange={(event) => updateRoute({ nextChallengeId: event.target.value || undefined })}>
                    <option value="">Choose a challenge</option>
                    {destinationOptions(route.nextChallengeId)}
                  </select>
                </label>
              </div>
            );
          })}
        </div>
      ) : showNext && (
        <label>On completion
          <select value={item.nextChallengeId ?? ''} onChange={(event) => change({ ...item, nextChallengeId: event.target.value || undefined })}>
            <option value="">{destinations.length ? 'Continue to the next challenge in the list' : 'Finish the hunt'}</option>
            {destinationOptions(item.nextChallengeId)}
          </select>
        </label>
      )}
      <div className="flex flex-wrap gap-4">
        <button className="studio-text-action" type="button" disabled={index === 0} onClick={() => move(-1)}>Move up</button>
        <button className="studio-text-action" type="button" disabled={index === challenges.length - 1} onClick={() => move(1)}>Move down</button>
        <button className="studio-text-action" type="button" onClick={remove}>Remove challenge</button>
      </div>
    </fieldset>
  );
}
