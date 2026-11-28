'use client';

import { useActionState } from 'react';
import { CopyCode } from '../../copy-code';

export type JoinKeyState = { inviteCode?: string; error?: string };

export function PrivateJoinKey({ sessionId, replace }: {
  sessionId: string;
  replace: () => Promise<JoinKeyState>;
}) {
  const [state, action, pending] = useActionState(replace, {});

  return (
    <div className="grid gap-3">
      {!pending && state.inviteCode && (
        <CopyCode key={state.inviteCode} label="Hunt key" value={`${sessionId}.${state.inviteCode}`} />
      )}
      <form action={action} className="grid gap-2">
        {state.error && <p className="hunt-feedback" role="alert">{state.error}</p>}
        <p className="text-muted">A new key replaces the previous key. Existing registrations stay active.</p>
        <button className="button-secondary justify-self-start" disabled={pending}>
          {pending ? 'Generating…' : 'Generate new hunt key'}
        </button>
      </form>
    </div>
  );
}
