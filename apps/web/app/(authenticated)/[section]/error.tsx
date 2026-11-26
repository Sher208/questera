'use client';

export default function SectionError({ reset }: { reset: () => void }) {
  return (
    <section className="panel max-w-lg">
      <h1 className="text-xl font-semibold">This page couldn’t load</h1>
      <button type="button" onClick={reset} className="button mt-4">Try again</button>
    </section>
  );
}
