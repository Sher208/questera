import Link from 'next/link';
import { redirect } from 'next/navigation';
import { gameRequest } from '../game-api';
import { EmptyState, PageHeading, SectionPanel, StatusBadge } from '../page-ui';

type Hunt = {
  id: string;
  title: string;
  startsAt: string;
  status: 'UPCOMING' | 'ACTIVE' | 'CLOSED';
  completed: boolean;
  runId: string | null;
};

const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });

async function openHunt(sessionId: string) {
  'use server';
  const response = await gameRequest(`challenge-runs/sessions/${encodeURIComponent(sessionId)}`, {});
  if (!response.ok) redirect('/my-hunts?unavailable=1');
  const { id }: { id: string } = await response.json();
  redirect(`/play/${id}`);
}

export default async function MyHunts({ searchParams }: { searchParams: Promise<{ unavailable?: string }> }) {
  const response = await gameRequest('sessions/mine');
  if (!response.ok) throw new Error('Unable to load your hunts.');
  const hunts: Hunt[] = await response.json();
  const { unavailable } = await searchParams;
  return (
    <>
      <PageHeading title="My Hunts" />
      {unavailable && <p role="alert" className="hunt-feedback mb-4">This hunt is unavailable. Check the start and end times.</p>}
      {hunts.length === 0 && <SectionPanel title="Registered hunts"><EmptyState>No registered hunts yet. <Link className="font-semibold text-accent" href="/explore">Explore public hunts</Link>.</EmptyState></SectionPanel>}
      <div className="grid gap-4 sm:grid-cols-2">
        {hunts.map((hunt) => {
          const before = hunt.status === 'UPCOMING';
          const after = hunt.status === 'CLOSED';
          const available = !before && !after;
          const status = hunt.completed ? 'Completed' : before ? 'Upcoming' : after ? 'Closed' : 'In progress';
          const tone = hunt.completed ? 'success' : available ? 'accent' : before ? 'warning' : 'neutral';
          return (
            <SectionPanel title={hunt.title} key={hunt.id}>
              <div className="section-body flex flex-wrap items-center justify-between gap-3 text-sm">
                <div className="grid gap-2">
                  <StatusBadge tone={tone}>{status}</StatusBadge>
                  <time className="text-muted" dateTime={hunt.startsAt}>{date.format(new Date(hunt.startsAt))} IST</time>
                </div>
                {hunt.runId ? (
                  <Link className={hunt.completed || after ? 'button-secondary' : 'button'} href={`/play/${hunt.runId}`}>
                    {hunt.completed ? 'View result' : after ? 'View progress' : 'Resume hunt'}
                  </Link>
                ) : available && (
                  <form action={openHunt.bind(null, hunt.id)}>
                    <button className="button">Start hunt</button>
                  </form>
                )}
              </div>
            </SectionPanel>
          );
        })}
      </div>
    </>
  );
}
