import type { AdventureStop, Challenge, ExperienceDraft } from '@questera/contracts';
import type { SetStateAction } from 'react';
import { RouteMap, type MapConfig } from '../route-map';
import { ChallengeEditor } from './challenge-editor';

export function blankChallenge(stopId?: string): Challenge {
  const emptyCondition = { challengeIds: [], mode: 'ALL' as const, count: 1 };
  return {
    id: crypto.randomUUID(), ...(stopId && { stopId }), title: '', instructions: '', type: 'STORY', mode: 'ON_SUBMISSION',
    criteria: '', answer: '', options: [], tolerance: 0, hints: [], optional: false, branch: null,
    unlock: emptyCondition, verification: emptyCondition, rules: { maxAttempts: null, retryDelaySeconds: 0 },
  };
}

export function RouteEditor({ draft, config, selectedId, select, change, changeChallenge }: {
  draft: ExperienceDraft;
  config: MapConfig;
  selectedId?: string;
  select: (id?: string) => void;
  change: (draft: ExperienceDraft) => void;
  changeChallenge: (id: string, update: SetStateAction<Challenge>) => void;
}) {
  const { stops, challenges } = draft;
  const stop = stops.find(item => item.id === selectedId) ?? stops[0];
  const stopIndex = stops.findIndex(item => item.id === stop?.id);
  const items = challenges.filter(item => item.stopId === stop?.id);

  function updateStop(patch: Partial<AdventureStop>) {
    change({ ...draft, stops: stops.map(item => item.id === stop?.id ? { ...item, ...patch } : item) });
  }

  function reorderStops(offset: number) {
    const ordered = [...stops];
    const [item] = ordered.splice(stopIndex, 1);
    ordered.splice(stopIndex + offset, 0, item);
    const stopOrder = new Map(ordered.map((entry, index) => [entry.id, index]));
    change({ ...draft, stops: ordered, challenges: [...challenges].sort((a, b) =>
      (stopOrder.get(a.stopId ?? '') ?? ordered.length) - (stopOrder.get(b.stopId ?? '') ?? ordered.length)) });
  }

  function removeStop() {
    if (items.length && !window.confirm(`Delete this stop and its ${items.length === 1 ? 'challenge' : `${items.length} challenges`}?`)) return;
    const remaining = stops.filter(item => item.id !== stop.id);
    change({ ...draft, stops: remaining, challenges: challenges.filter(item => item.stopId !== stop.id) });
    select(remaining[Math.min(stopIndex, remaining.length - 1)]?.id);
  }

  function moveChallenge(item: Challenge, offset: number) {
    const destination = items[items.indexOf(item) + offset];
    const ordered = [...challenges];
    const index = ordered.indexOf(item);
    const target = ordered.indexOf(destination);
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    change({ ...draft, challenges: ordered });
  }

  function addChallenge() {
    const ordered = [...challenges];
    const laterStops = stops.slice(stopIndex + 1);
    const index = ordered.findIndex(item => laterStops.some(later => later.id === item.stopId));
    ordered.splice(index === -1 ? ordered.length : index, 0, blankChallenge(stop.id));
    change({ ...draft, challenges: ordered });
  }

  return <div className="studio-fields">
    <div className="adventure-layout">
      {stop ? <RouteMap config={config} stops={stops} selectedId={stop.id} select={select}
        place={({ lat, lng }) => updateStop({ latitude: lat, longitude: lng })} />
        : <p className="hunt-feedback">Add a stop to place its pin.</p>}
      <section aria-label="Route stops" className="grid content-start gap-3 rounded-card border border-line bg-surface p-4">
        <ol className="grid gap-1">
          {stops.map((item, index) => <li key={item.id}>
            <button type="button" className="adventure-stop-button" aria-pressed={item.id === stop?.id} onClick={() => select(item.id)}>
              <span className="min-w-0 wrap-break-word">{index + 1}. {item.title || 'Untitled stop'}</span>
              <span className="shrink-0 text-xs font-normal">{challenges.filter(challenge => challenge.stopId === item.id).length} challenges</span>
            </button>
          </li>)}
        </ol>
        <button type="button" className="button-secondary justify-self-start" disabled={stops.length >= 30} onClick={() => {
          const item = { id: crypto.randomUUID(), title: '', arrivalNote: '' };
          change({ ...draft, stops: [...stops, item] });
          select(item.id);
        }}>Add stop</button>
      </section>
    </div>
    {stop && <fieldset className="studio-fields studio-challenge" id={`studio-stop-${stop.id}`} tabIndex={-1}>
      <legend>Stop {stopIndex + 1}</legend>
      <label>Stop title<input className="form-field" value={stop.title} maxLength={120} onChange={event => updateStop({ title: event.target.value })} /></label>
      <label>Arrival note<textarea className="form-field" rows={3} value={stop.arrivalNote} maxLength={1000} onChange={event => updateStop({ arrivalNote: event.target.value })} /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        {([{ key: 'latitude', max: 90 }, { key: 'longitude', max: 180 }] as const).map(({ key, max }) =>
          <label key={key}>{key === 'latitude' ? 'Pin latitude' : 'Pin longitude'}
            <input className="form-field" type="number" step="any" min={-max} max={max} value={stop[key] ?? ''}
              onChange={event => updateStop({ [key]: event.target.value === '' ? undefined : event.target.valueAsNumber })} />
          </label>)}
      </div>
      <div className="flex flex-wrap gap-4">
        <button className="studio-text-action" type="button" disabled={stopIndex === 0} onClick={() => reorderStops(-1)}>Move stop up</button>
        <button className="studio-text-action" type="button" disabled={stopIndex === stops.length - 1} onClick={() => reorderStops(1)}>Move stop down</button>
        <button className="studio-text-action" type="button" onClick={removeStop}>Delete stop</button>
      </div>
      {items.map((item, index) => <ChallengeEditor key={item.id} item={item} index={index} count={items.length}
        mapsKey={config.apiKey} earlier={items.slice(0, index)} progression="SEQUENTIAL" mapAdventure
        change={update => changeChallenge(item.id, update)} move={offset => moveChallenge(item, offset)}
        remove={() => change({ ...draft, challenges: challenges.filter(challenge => challenge.id !== item.id) })} />)}
      <button type="button" className="button-secondary justify-self-start" disabled={challenges.length >= 30}
        onClick={addChallenge}>Add challenge</button>
    </fieldset>}
  </div>;
}
