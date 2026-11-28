import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Competition, Participation } from '@questera/contracts';
import { TravelFeature } from '../../travel-feature';
import { CalendarDays, Compass, KeyRound, MapPin, Users } from 'lucide-react';
import { gameRequest } from '../game-api';
import { EmptyCard, PageHeading, StatusBadge } from '../page-ui';
import { SubmitButton } from '../submit-button';

type PublicSession = {
  id: string;
  title: string;
  city: string;
  meetingPoint: string;
  startsAt: string;
  endsAt: string;
  availableSeats: number;
  registrationOpen: boolean;
  registered: boolean;
  format: Participation;
  competition: Competition;
};

const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });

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
  return (
    <>
      <PageHeading title="Explore" description="Find a real-world hunt and plan your next day out." />
      {registration === 'failed' && (
        <p role="alert" className="hunt-feedback mb-4">Registration failed. Check the available seats and session times.</p>
      )}
      {!after && (
        <TravelFeature title="The city is your game board">
          <p>Follow clues, solve challenges, and discover places along the way.</p>
          <Link className="button-on-dark" href="/explore/join">
            <KeyRound aria-hidden="true" className="size-4 shrink-0" /> Join with a hunt key
          </Link>
        </TravelFeature>
      )}
      <section aria-labelledby="public-hunts" className="mt-7 grid gap-3 sm:mt-9 sm:gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-heading" id="public-hunts">Public hunts</h2>
          {after && <Link className="button-secondary" href="/explore">First page</Link>}
        </div>
        {sessions.length === 0 ? (
          <EmptyCard icon={Compass} title="No public hunts available">
            Public hunts will appear here when hosts list them.
          </EmptyCard>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,23rem),1fr))] gap-4">
            {sessions.map(session => (
              <li key={session.id} className="min-w-0"><HuntCard session={session} /></li>
            ))}
          </ul>
        )}
        {nextCursor && (
          <Link className="button-secondary justify-self-start" href={`/explore?after=${encodeURIComponent(nextCursor)}`}>More hunts</Link>
        )}
      </section>
    </>
  );
}

function HuntCard({ session }: { session: PublicSession }) {
  const canRegister = !session.registered && session.registrationOpen && session.availableSeats > 0;
  const status = session.registered ? 'Registered'
    : canRegister ? 'Registration open' : session.registrationOpen ? 'Session full' : 'Registration closed';
  return (
    <article className="session-card">
      <div className="session-card-body">
        <div className="grid gap-2">
          <StatusBadge tone={session.registered || canRegister ? 'success' : 'neutral'}>{status}</StatusBadge>
          <h3>{session.title}</h3>
        </div>
        <ul className="session-meta">
          <li><MapPin aria-hidden="true" /><span>{session.meetingPoint} · {session.city}</span></li>
          <li>
            <CalendarDays aria-hidden="true" />
            <span><time dateTime={session.startsAt}>{date.formatRange(new Date(session.startsAt), new Date(session.endsAt))}</time> IST</span>
          </li>
          <li>
            <Users aria-hidden="true" />
            <span>{session.format === 'TEAM' ? 'Team' : 'Solo'} · {session.competition === 'FASTEST_FINISH' ? 'Fastest finish' : 'Completion only'}</span>
          </li>
        </ul>
      </div>
      {session.registered && (
        <footer className="session-card-footer">
          <Link className="button-secondary" href={`/my-hunts#hunt-${session.id}`}>View in My Hunts</Link>
        </footer>
      )}
      {canRegister && (
        <footer className="session-card-footer">
          <p className="text-muted">{session.availableSeats} {session.availableSeats === 1 ? 'seat' : 'seats'} left</p>
          <form action={register.bind(null, session.id)}>
            <SubmitButton pendingLabel="Registering…">Register</SubmitButton>
          </form>
        </footer>
      )}
    </article>
  );
}
