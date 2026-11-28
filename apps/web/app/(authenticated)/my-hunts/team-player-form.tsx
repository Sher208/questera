'use client';

import { useActionState, useId, useState } from 'react';
import { maxTeamRequestRecipients, type TeamPlayer } from '@questera/contracts';

export type PlayerSearch = { players?: TeamPlayer[]; error?: string };
export type TeamRequestFeedback = { error?: string };

export function TeamPlayerForm({ create, registeredPlayersOnly, search, submit }: {
  create?: boolean;
  registeredPlayersOnly: boolean;
  search: (_state: PlayerSearch, form: FormData) => Promise<PlayerSearch>;
  submit: (_state: TeamRequestFeedback, form: FormData) => Promise<TeamRequestFeedback>;
}) {
  const [results, searchAction, searching] = useActionState(search, {});
  const [feedback, submitAction, saving] = useActionState(submit, {});
  const submitFormId = useId();
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<TeamPlayer[]>([]);
  const atLimit = selected.length >= maxTeamRequestRecipients;

  return (
    <div className="grid gap-3 pb-3">
      {create && (
        <label className="grid gap-1.5 font-medium">Team name
          <input className="form-field font-normal" form={submitFormId} name="name" maxLength={60}
            value={name} onChange={event => setName(event.target.value)} required />
        </label>
      )}
      <form action={searchAction} className="grid gap-2">
        <label className="grid gap-1.5 font-medium">
          {registeredPlayersOnly ? 'Find players registered for this hunt' : 'Find Questera players'}
          <input className="form-field font-normal" type="search" name="search" placeholder="Display name"
            value={query} onChange={event => setQuery(event.target.value)} minLength={2} maxLength={80} required />
        </label>
        <button className="button-secondary justify-self-start" disabled={searching || saving}>
          {searching ? 'Searching…' : 'Search players'}
        </button>
      </form>
      {results.error && <p role="alert" className="hunt-feedback">{results.error}</p>}
      {results.players?.length === 0 && <p role="status" className="text-muted">No eligible players match that name.</p>}
      {!!results.players?.length && (
        <ul className="grid gap-2" aria-label="Player search results">
          {results.players.map(player => {
            const added = selected.some(({ id }) => id === player.id);
            return (
              <li key={player.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="wrap-break-word">{player.displayName}</span>
                <button type="button" className="button-secondary" disabled={added || atLimit || saving}
                  aria-label={added ? `${player.displayName} added` : `Add ${player.displayName}`}
                  onClick={() => setSelected(players => [...players, player])}>
                  {added ? 'Added' : 'Add'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <form action={submitAction} id={submitFormId} className="grid gap-2">
        {selected.length > 0 && (
          <ul className="grid gap-2" aria-label="Selected players">
            {selected.map(player => (
              <li key={player.id} className="flex flex-wrap items-center justify-between gap-2">
                <input type="hidden" name="recipientId" value={player.id} />
                <span className="wrap-break-word">{player.displayName}</span>
                <button type="button" className="button-secondary" disabled={saving}
                  aria-label={`Remove ${player.displayName}`}
                  onClick={() => setSelected(players => players.filter(({ id }) => id !== player.id))}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        {atLimit && <p role="status" className="text-muted">You can send up to {maxTeamRequestRecipients} requests at a time.</p>}
        {feedback.error && <p role="alert" className="hunt-feedback">{feedback.error}</p>}
        <button className="button-secondary justify-self-start" disabled={saving || (!create && !selected.length)}>
          {saving ? 'Saving…' : create ? (selected.length ? 'Create team and send requests' : 'Create team') : 'Send requests'}
        </button>
      </form>
    </div>
  );
}
