'use client';

import { useEffect } from 'react';
import { Compass } from 'lucide-react';
import { telemetry } from '../observability';
import './globals.css';

export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => { telemetry.captureException(error); }, [error]);
  return (
    <html lang="en">
      <body>
        <main className="shell py-8">
          <section className="panel empty-panel">
            <span className="empty-icon"><Compass aria-hidden="true" /></span>
            <h1 className="section-heading">This page couldn’t load</h1>
            <button type="button" className="button mt-2" onClick={reset}>Try again</button>
          </section>
        </main>
      </body>
    </html>
  );
}
