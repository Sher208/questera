import { healthResponseSchema } from '@questera/contracts';

export const dynamic = 'force-dynamic';

async function getStatus() {
  try {
    const baseUrl = process.env.API_BASE_URL ?? 'http://127.0.0.1:3001';
    const response = await fetch(new URL('/api/v1/health', baseUrl), {
      cache: 'no-store',
      signal: AbortSignal.timeout(3500),
    });
    const health = healthResponseSchema.parse(await response.json());
    if (response.ok && health.status === 'ok') return 'API and database connected';
    if (response.status === 503 && health.status === 'degraded') return 'Database unavailable';
  } catch {
    return 'API unreachable';
  }

  return 'Unexpected API response';
}

export default async function Home() {
  const status = await getStatus();
  return (
    <main className="mx-auto max-w-xl px-6 py-20">
      <h1 className="text-4xl font-semibold tracking-tight">Questera</h1>
      <section className="mt-8 rounded-2xl border border-neutral-200 bg-white p-6">
        <h2 className="font-semibold">Development status</h2>
        <p className="mt-2 text-neutral-700">{status}</p>
      </section>
    </main>
  );
}
