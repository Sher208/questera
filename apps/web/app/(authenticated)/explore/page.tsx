import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Competition, Participation } from '@questera/contracts';
import { gameRequest } from '../game-api';
import { EmptyState, PageHeading, SectionPanel } from '../page-ui';

type PublicSession = {
  id: string;
  title: string;
  city: string;
  meetingPoint: string;
  startsAt: string;
  endsAt: string;
  availableSeats: number;
  registrationOpen: boolean;
  format: Participation;
  competition: Competition;
};

async function register(sessionId: string) {
  'use server';
  const response = await gameRequest(`sessions/${sessionId}/registrations`, {});
  redirect(response.ok ? '/my-hunts' : '/explore?registration=failed');
}

export default async function Explore({ searchParams }: {
  searchParams: Promise<{ after?: string; registration?: string }>;
}) {
  const { after, registration } = await searchParams;
  const response = await gameRequest(after ? `sessions?after=${encodeURIComponent(after)}` : 'sessions');
  if (after && (response.status === 400 || response.status === 404)) redirect('/explore');
  if (!response.ok) throw new Error('Unable to load public hunts.');
  const { sessions, nextCursor }: { sessions: PublicSession[]; nextCursor: string | null } = await response.json();
  const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
  return (
    <>
      <PageHeading title="Explore" action={<Link className="button-secondary" href="/explore/join">Join with a hunt key</Link>} />
      {registration === 'failed' && <p role="alert" className="hunt-feedback mb-4">Registration failed. Check the available seats and session times.</p>}
      <div className="grid gap-4">
        {sessions.length === 0 && <SectionPanel title="Public hunts"><EmptyState>No public hunts are available.</EmptyState></SectionPanel>}
        {sessions.map(session => {
          const { registrationOpen } = session;
          return (
            <SectionPanel key={session.id} title={session.title}>
              <div className="section-body grid gap-2 text-sm">
                <p>{session.city} · {session.meetingPoint}</p>
                <p>{date.formatRange(new Date(session.startsAt), new Date(session.endsAt))} IST</p>
                <p>{session.format === 'TEAM' ? 'Team' : 'Solo'} · {session.competition === 'FASTEST_FINISH' ? 'Fastest finish' : 'Completion only'}</p>
                <p>{session.availableSeats} seats available</p>
                {registrationOpen && session.availableSeats > 0 ? (
                  <form action={register.bind(null, session.id)}><button className="button">Register</button></form>
                ) : <p>{registrationOpen ? 'Session full' : 'Registration closed'}</p>}
              </div>
            </SectionPanel>
          );
        })}
        {nextCursor && <Link href={`/explore?after=${nextCursor}`}>More hunts</Link>}
      </div>
    </>
  );
}
