import { auth } from '@clerk/nextjs/server';
import { profileResponseSchema } from '@questera/contracts';
import { notFound } from 'next/navigation';
import { sections } from '../sections';

async function Profile() {
  const { getToken } = await auth();
  const token = await getToken();
  if (!token) throw new Error('No active Clerk session.');

  const baseUrl = process.env.API_BASE_URL ?? 'http://127.0.0.1:3001';
  const response = await fetch(new URL('/api/v1/me', baseUrl), {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Profile request failed (${response.status}).`);
  const profile = profileResponseSchema.parse(await response.json());

  return (
    <section className="panel max-w-lg">
      <h2 className="text-lg font-semibold">{profile.displayName ?? 'Questera member'}</h2>
      <dl className="mt-4 grid gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <dt className="text-muted">Capabilities</dt>
          <dd>{[
            profile.capabilities.play && 'Player',
            profile.capabilities.host && 'Gamemaster',
            profile.capabilities.moderate && 'Administrator',
          ].filter(Boolean).join(', ')}</dd>
        </div>
      </dl>
    </section>
  );
}

export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const destination = sections.find(({ slug }) => slug === section);
  if (!destination) notFound();

  return (
    <>
      <h1 className="text-4xl font-semibold tracking-tight md:text-5xl">{destination.name}</h1>
      <p className="mb-8 mt-3 text-muted">{destination.description}</p>
      {section === 'profile' && <Profile />}
    </>
  );
}
