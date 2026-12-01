'use client';

import { useEffect } from 'react';
import { telemetry } from '../../observability';

export default function SectionError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => { telemetry.captureException(error); }, [error]);
  return (
    <section className="panel empty-panel">
      <h1 className="text-2xl font-semibold tracking-tight">This page couldn’t load</h1>
      <button type="button" onClick={reset} className="button mt-2">Try again</button>
    </section>
  );
}
