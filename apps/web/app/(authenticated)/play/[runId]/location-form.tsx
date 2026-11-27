'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import type { LocationSubmission } from '@questera/contracts';
import { getBrowserLocation } from '../../browser-location';

const messages = {
  VERIFIED: 'Checkpoint verified.',
  OUTSIDE_RADIUS: 'You’re outside the checkpoint area. Follow the clue and try again.',
  LOW_ACCURACY: 'Your location reading is too imprecise. Move to an open area and try again.',
  STALE: 'That location reading is out of date. Check your device clock and try again.',
  RATE_LIMITED: 'Wait a few seconds before checking your location again.',
  CONFLICT: 'This checkpoint is no longer available. Refresh the hunt and check the session status.',
  RETRY: 'Questera could not verify your location. Try again.',
  UNAVAILABLE: 'Questera could not verify your location. Try again.',
};
export type LocationResponse = keyof typeof messages;

export function LocationForm({ challengeId, submit }: {
  challengeId: string;
  submit: (submission: LocationSubmission) => Promise<LocationResponse>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState('');
  const retry = useRef<LocationSubmission>(null);

  function checkLocation() {
    setMessage('');
    startTransition(async () => {
      if (!retry.current) {
        try {
          const location = await getBrowserLocation();
          retry.current = { id: crypto.randomUUID(), challengeId, location };
        } catch (error) {
          setMessage(error instanceof Error ? error.message : 'Could not get your location.');
          return;
        }
      }

      try {
        const result = await submit(retry.current);
        if (result !== 'RETRY') retry.current = null;
        setMessage(messages[result]);
        if (result === 'VERIFIED' || result === 'CONFLICT') router.refresh();
      } catch {
        setMessage(messages.UNAVAILABLE);
      }
    });
  }

  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted">Questera checks your current location and saves the verification result.</p>
      <button type="button" className="button sm:justify-self-start" onClick={checkLocation} disabled={pending}>
        {pending ? 'Checking location…' : 'Check my location'}
      </button>
      {message && <p role="status" className="hunt-feedback">{message}</p>}
    </div>
  );
}
