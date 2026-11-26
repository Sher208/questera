'use client';

export default function SectionError({ reset }: { reset: () => void }) {
  return (
    <section className="panel empty-panel">
      <h1 className="text-2xl font-semibold tracking-tight">This page couldn’t load</h1>
      <button type="button" onClick={reset} className="button mt-2">Try again</button>
    </section>
  );
}
