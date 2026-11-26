import { healthResponseSchema } from '@questera/contracts';
import { Brand } from '../brand';

export const dynamic = 'force-dynamic';

async function getStatus() {
  try {
    const baseUrl = process.env.API_BASE_URL ?? 'http://127.0.0.1:3001';
    const response = await fetch(new URL('/api/v1/health', baseUrl), {
      cache: 'no-store',
      signal: AbortSignal.timeout(3500),
    });
    const health = healthResponseSchema.parse(await response.json());
    if (response.ok && health.status === 'ok') return { healthy: true, label: 'API and database connected' };
    if (response.status === 503 && health.status === 'degraded') return { healthy: false, label: 'Database unavailable' };
  } catch {
    return { healthy: false, label: 'API unreachable' };
  }

  return { healthy: false, label: 'Unexpected API response' };
}

export default async function StatusPage() {
  const status = await getStatus();
  return (
    <>
      <header className="site-header"><div className="shell public-header"><Brand /></div></header>
      <main className="shell py-12 md:py-16">
        <header className="page-heading"><h1>Development status</h1></header>
        <section className="panel flex max-w-2xl items-center gap-3" aria-label="API and database">
          <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${status.healthy ? 'bg-emerald-700' : 'bg-accent'}`} />
          <p className="font-semibold">{status.label}</p>
        </section>
      </main>
    </>
  );
}
