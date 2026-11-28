'use client';

import { useActionState } from 'react';
import { CopyCode } from '../copy-code';

export type InviteState = { inviteCode?: string; error?: string };

export function TeamInviteForm({ invite }: { invite: () => Promise<InviteState> }) {
  const [state, action, pending] = useActionState(invite, {});
  return (
    <div className="grid gap-2">
      <p className="text-muted">Share your team code with friends who registered for this hunt.</p>
      {!pending && state.inviteCode && <CopyCode key={state.inviteCode} label="Team code" value={state.inviteCode} />}
      <form action={action} className="grid gap-2">
        {state.error && <p role="alert" className="hunt-feedback">{state.error}</p>}
        <button className="button-secondary justify-self-start" disabled={pending}>
          {pending ? 'Creating code…' : 'Create new team code'}
        </button>
        <p className="text-muted">A new code replaces your previous code.</p>
      </form>
    </div>
  );
}
