'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { CopyCode } from '../../copy-code';

export type ScheduleState = { error?: string; inviteCode?: string; id?: string };

export function ScheduleForm({ schedule }: { schedule: (state: ScheduleState, form: FormData) => Promise<ScheduleState> }) {
  const [state, action, pending] = useActionState(schedule, {});
  if (state.inviteCode && state.id) {
    return (
      <div className="section-body grid gap-4">
        <p>Players can paste this key in Explore → Join with a hunt key.</p>
        <CopyCode label="Hunt key" value={`${state.id}.${state.inviteCode}`} />
        <Link className="button justify-self-start" href={`/live/${state.id}`}>Open session</Link>
      </div>
    );
  }

  return (
    <form action={action} className="section-body grid gap-4 text-sm">
      {state.error && <p className="hunt-feedback" role="alert">{state.error}</p>}
      <fieldset disabled={pending} className="grid min-w-0 gap-4" aria-label="Session details">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5 font-medium">Kickoff (IST)
            <input required type="datetime-local" name="startsAt" className="form-field w-full font-normal" />
          </label>
          <label className="grid gap-1.5 font-medium">Session close (IST)
            <input required type="datetime-local" name="endsAt" className="form-field w-full font-normal" />
          </label>
          <label className="grid gap-1.5 font-medium">Visibility
            <select name="visibility" className="form-field font-normal">
              <option value="PUBLIC">Public</option>
              <option value="PRIVATE">Private</option>
            </select>
          </label>
          <label className="grid gap-1.5 font-medium">Participation
            <select name="format" className="form-field font-normal">
              <option value="SOLO">Solo</option>
              <option value="TEAM">Team</option>
            </select>
          </label>
          <label className="grid gap-1.5 font-medium">Competition
            <select name="competition" className="form-field font-normal">
              <option value="COMPLETION">Completion only</option>
              <option value="FASTEST_FINISH">Fastest finish</option>
            </select>
          </label>
          <label className="grid gap-1.5 font-medium">Seats
            <input required type="number" name="capacity" min={1} max={2147483647} defaultValue={20} className="form-field font-normal" />
          </label>
        </div>
        <label className="grid gap-1.5 font-medium">Review period after session close (minutes)
          <input required type="number" name="reviewMinutes" min={0} max={1440} defaultValue={60} className="form-field font-normal sm:max-w-40" />
        </label>
        <p className="text-muted">Fastest finish counts from kickoff to final approval, including review time.</p>
        <label className="flex min-h-11 items-center gap-2 font-medium">
          <input type="checkbox" name="allowLateEntry" className="accent-accent" /> Allow late entry
        </label>
      </fieldset>
      <button className="button justify-self-start" disabled={pending}>{pending ? 'Scheduling…' : 'Schedule hunt'}</button>
    </form>
  );
}
