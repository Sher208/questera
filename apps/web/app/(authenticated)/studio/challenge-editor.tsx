import { verificationModes, type Challenge } from '@questera/contracts';
import type { SetStateAction } from 'react';
import { CheckpointEditor } from './checkpoint-editor';

const types = { CHOICE: 'Route choice', COMPOSITE: 'Composite evidence', PHOTO: 'Photo', TEXT: 'Text', NUMERIC: 'Number', MULTIPLE_CHOICE: 'Multiple choice', STORY: 'Story card', GPS: 'GPS checkpoint' };
const modes = { MANUAL: 'Manual review', AUTOMATIC: 'Automatic', ON_SUBMISSION: 'Approve on submission' };

export function ChallengeEditor({ item, index, count, mapsKey, earlier, progression, mapAdventure, change, move, remove }: {
  item: Challenge;
  index: number;
  count: number;
  mapsKey?: string;
  earlier: Challenge[];
  progression: 'SEQUENTIAL' | 'OPEN' | 'DEPENDENCY';
  mapAdventure?: boolean;
  change: (item: SetStateAction<Challenge>) => void;
  move: (offset: number) => void;
  remove: () => void;
}) {
  return (
    <fieldset className="studio-fields studio-challenge" id={`studio-challenge-${item.id}`} tabIndex={-1}>
      <legend>Challenge {index + 1}</legend>
      <label>Title<input className="form-field" maxLength={120} value={item.title} onChange={(event) => change({ ...item, title: event.target.value })} /></label>
      <label>Instructions<textarea className="form-field" maxLength={4000} value={item.instructions} onChange={(event) => change({ ...item, instructions: event.target.value })} /></label>
      <label>Input type
        <select className="form-field" value={item.type} onChange={(event) => {
          const type = event.target.value as Challenge['type'];
          change({ ...item, type, mode: verificationModes(type)[0], answer: '', criteria: '', tolerance: 0,
            checkpoint: undefined, optional: type === 'CHOICE' ? false : item.optional, verification: { challengeIds: [], mode: 'ALL', count: 1 }, options: type === 'MULTIPLE_CHOICE' || type === 'CHOICE' ? ['', ''] : [] });
        }}>
          {Object.entries(types).filter(([type]) => !mapAdventure || (type !== 'CHOICE' && type !== 'COMPOSITE'))
            .map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label>Verification
        <select className="form-field" value={item.mode} onChange={(event) => change({ ...item, mode: event.target.value as Challenge['mode'], answer: '', criteria: '', tolerance: 0 })}>
          {verificationModes(item.type).map((mode) => <option key={mode} value={mode}>{modes[mode]}</option>)}
        </select>
      </label>
      {item.mode === 'MANUAL' && <label>Private review criteria<textarea className="form-field" maxLength={2000} value={item.criteria} onChange={(event) => change({ ...item, criteria: event.target.value })} /></label>}
      {item.type === 'GPS' && <CheckpointEditor checkpoint={item.checkpoint} mapsKey={mapsKey}
        change={(patch) => change((current) => current.type === 'GPS'
          ? { ...current, checkpoint: { ...current.checkpoint, ...patch } }
          : current)} />}
      {item.mode === 'AUTOMATIC' && item.type !== 'MULTIPLE_CHOICE' && item.type !== 'GPS' && item.type !== 'COMPOSITE' && (
        <label>Private expected answer<input className="form-field" maxLength={500} value={item.answer} type={item.type === 'NUMERIC' ? 'number' : 'text'} step="any" onChange={(event) => change({ ...item, answer: event.target.value })} /></label>
      )}
      {item.type === 'NUMERIC' && item.mode === 'AUTOMATIC' && (
        <label>Allowed tolerance<input className="form-field" type="number" min={0} max={1e9} step="any" value={item.tolerance} onChange={(event) => change({ ...item, tolerance: Number(event.target.value) })} /></label>
      )}
      {(item.type === 'MULTIPLE_CHOICE' || item.type === 'CHOICE') && (
        <div className="studio-fields">
          {item.options.map((option, optionIndex) => (
            <div key={optionIndex} className="flex items-end gap-2">
              <label className="flex-1">Choice {optionIndex + 1}
                <input className="form-field" maxLength={200} value={option} onChange={(event) => change({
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
          {item.type === 'MULTIPLE_CHOICE' && <label>Private correct choice
            <select className="form-field" value={item.answer} onChange={(event) => change({ ...item, answer: event.target.value })}>
              <option value="">Select a choice</option>
              {[...new Set(item.options.filter(Boolean))].map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>}
        </div>
      )}
      {item.type === 'CHOICE' && <p className="text-sm text-muted">Players choose one route permanently for their whole team. Configure the challenges for each route below this card.</p>}
      {item.type === 'COMPOSITE' && <ConditionEditor label="Verified evidence" value={item.verification} earlier={earlier}
        change={verification => change({ ...item, verification })} />}
      <details className="studio-fields">
        <summary className="cursor-pointer font-semibold">Progression rules</summary>
        {item.type !== 'CHOICE' && <label className="flex items-center gap-3">
          <input type="checkbox" checked={item.optional} onChange={event => change({ ...item, optional: event.target.checked })} />
          Optional challenge
        </label>}
        <p className="text-sm text-muted">Optional challenges earn points but are not required to finish. Players can return to them before finishing the hunt.</p>
        {!mapAdventure && <label>Route
          <select className="form-field" value={item.branch?.challengeId ?? ''} onChange={event => {
            const source = earlier.find(candidate => candidate.id === event.target.value);
            change({ ...item, branch: source ? { challengeId: source.id, option: source.options[0] ?? '' } : null });
          }}>
            <option value="">All routes</option>
            {earlier.filter(candidate => candidate.type === 'CHOICE').map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.title || 'Untitled route choice'}</option>)}
          </select>
        </label>}
        {item.branch && <label>Chosen option
          <select className="form-field" value={item.branch.option} onChange={event => change({ ...item, branch: { ...item.branch!, option: event.target.value } })}>
            {(earlier.find(candidate => candidate.id === item.branch?.challengeId)?.options ?? []).map((option, i) => <option key={i} value={option}>{option || 'Empty option'}</option>)}
          </select>
        </label>}
        {progression === 'DEPENDENCY' && <ConditionEditor label="Unlock after" value={item.unlock} earlier={earlier}
          change={unlock => change({ ...item, unlock })} />}
      </details>
      <fieldset className="studio-fields">
        <legend>Hints</legend>
        <p className="text-sm text-muted">Players can reveal these in order during play. Teammates share revealed hints. Hints do not change standings.</p>
        {item.hints.map((hint, hintIndex) => (
          <div key={hintIndex} className="grid gap-2">
            <label>Hint {hintIndex + 1}
              <textarea className="form-field" maxLength={1000} value={hint} onChange={(event) => change({ ...item,
                hints: item.hints.map((value, i) => i === hintIndex ? event.target.value : value) })} />
            </label>
            <button className="studio-text-action justify-self-start" type="button" aria-label={`Remove hint ${hintIndex + 1}`}
              onClick={() => change({ ...item, hints: item.hints.filter((_, i) => i !== hintIndex) })}>Remove hint</button>
          </div>
        ))}
        <button className="studio-text-action justify-self-start" type="button" disabled={item.hints.length >= 5}
          onClick={() => change({ ...item, hints: [...item.hints, ''] })}>Add hint</button>
      </fieldset>
      {!['STORY', 'CHOICE', 'COMPOSITE'].includes(item.type) && <fieldset className="studio-fields">
        <legend>Retry policy</legend>
        <label>Maximum attempts (leave blank for unlimited)
          <input className="form-field" type="number" min={1} max={1000} step={1} value={item.rules.maxAttempts ?? ''}
            onChange={(event) => change({ ...item, rules: { ...item.rules, maxAttempts: event.target.value === '' ? null : Number(event.target.value) } })} />
        </label>
        <label>Wait after an unsuccessful attempt (seconds)
          <input className="form-field" type="number" min={0} max={3600} step={1} value={item.rules.retryDelaySeconds}
            onChange={(event) => change({ ...item, rules: { ...item.rules, retryDelaySeconds: Number(event.target.value) } })} />
        </label>
        <p className="text-sm text-muted">Limits are shared by the team. Manual submissions count when sent; the wait starts when rejected. Stale or imprecise GPS readings do not count. With no attempts left, the entry remains on this challenge until the hunt ends.</p>
      </fieldset>}
      <div className="flex flex-wrap gap-4">
        <button className="studio-text-action" type="button" disabled={index === 0} onClick={() => move(-1)}>Move up</button>
        <button className="studio-text-action" type="button" disabled={index === count - 1} onClick={() => move(1)}>Move down</button>
        <button className="studio-text-action" type="button" onClick={remove}>Remove challenge</button>
      </div>
    </fieldset>
  );
}

function ConditionEditor({ label, value, earlier, change }: {
  label: string; value: Challenge['unlock']; earlier: Challenge[]; change: (value: Challenge['unlock']) => void;
}) {
  return <fieldset className="studio-fields">
    <legend>{label}</legend>
    <p className="text-sm text-muted">Select earlier challenges. Unchosen routes are excluded from the condition. Composite evidence verifies automatically and requires at least one verified challenge.</p>
    <label>Condition
      <select className="form-field" value={value.mode} onChange={event => change({ ...value, mode: event.target.value as Challenge['unlock']['mode'] })}>
        <option value="ALL">All selected challenges</option><option value="ANY">Any selected challenge</option><option value="N_OF_M">At least N selected challenges</option>
      </select>
    </label>
    {value.mode === 'N_OF_M' && <label>Required count<input className="form-field" type="number" min={1} max={30} value={value.count}
      onChange={event => change({ ...value, count: Number(event.target.value) })} /></label>}
    {earlier.map(candidate => <label key={candidate.id} className="flex items-center gap-3">
      <input type="checkbox" checked={value.challengeIds.includes(candidate.id)} onChange={event => change({ ...value,
        challengeIds: event.target.checked ? [...value.challengeIds, candidate.id] : value.challengeIds.filter(id => id !== candidate.id) })} />
      {candidate.title || 'Untitled challenge'}
    </label>)}
    {!earlier.length && <p className="text-sm text-muted">Add or move evidence challenges above this one first.</p>}
  </fieldset>;
}
