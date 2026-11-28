import Link from 'next/link';
import { Compass } from 'lucide-react';

export function MissingPage() {
  return (
    <section className="panel empty-panel">
      <span className="empty-icon"><Compass aria-hidden="true" /></span>
      <h1 className="text-3xl font-semibold tracking-tight">Page not found</h1>
      <p>Check the address or return to Explore.</p>
      <Link className="button mt-2" href="/explore">Explore Questera</Link>
    </section>
  );
}
