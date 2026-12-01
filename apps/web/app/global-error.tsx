'use client';
import { useEffect } from 'react';
import { telemetry } from '../observability';
export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => { telemetry.captureException(error); }, [error]);
  return <html lang="en"><body><h1>This page couldn’t load</h1><button onClick={reset}>Try again</button></body></html>;
}
