'use client';

import { useActionState } from 'react';
import type { TeamRequestFeedback } from './team-player-form';

export function TeamRequestResponse({ respond }: {
  respond: (_state: TeamRequestFeedback, form: FormData) => Promise<TeamRequestFeedback>;
}) {
  const [feedback, action, pending] = useActionState(respond, {});
  return (
    <form action={action} className="grid gap-2">
      {feedback.error && <p role="alert" className="hunt-feedback">{feedback.error}</p>}
      <div className="flex flex-wrap gap-2">
        <button className="button" name="decision" value="ACCEPT" disabled={pending}>Accept</button>
        <button className="button-secondary" name="decision" value="DECLINE" disabled={pending}>Decline</button>
      </div>
    </form>
  );
}
