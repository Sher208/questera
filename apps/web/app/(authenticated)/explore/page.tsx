import Link from 'next/link';
import { redirect } from 'next/navigation';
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
};

async function register(sessionId: string | null, form: FormData) {
  'use server';
  const id = sessionId ?? form.get('sessionId');
  const inviteCode = form.get('inviteCode');
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id)) redirect('/explore?registration=failed');
  const response = await gameRequest(`sessions/${id}/registrations`, {
    ...(typeof inviteCode === 'string' && { inviteCode: inviteCode.trim() }),
  });
  if (!response.ok) redirect('/explore?registration=failed');
  redirect('/my-hunts');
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
      <PageHeading title="Explore" />
      {registration === 'failed' && <p role="alert">Registration failed. Check the invitation, available seats, or session times.</p>}
      <div className="grid gap-4">
        {sessions.length === 0 && <SectionPanel title="Public hunts"><EmptyState>No public hunts are available.</EmptyState></SectionPanel>}
        {sessions.map(session => {
          const { registrationOpen } = session;
          return (
            <SectionPanel key={session.id} title={session.title}>
              <div className="section-body grid gap-2 text-sm">
                <p>{session.city} · {session.meetingPoint}</p>
                <p>{date.formatRange(new Date(session.startsAt), new Date(session.endsAt))} IST</p>
                <p>{session.availableSeats} seats available</p>
                {registrationOpen && session.availableSeats > 0 ? (
                  <form action={register.bind(null, session.id)}><button className="button">Register</button></form>
                ) : <p>{registrationOpen ? 'Session full' : 'Registration closed'}</p>}
              </div>
            </SectionPanel>
          );
        })}
        {nextCursor && <Link href={`/explore?after=${nextCursor}`}>More hunts</Link>}
        <SectionPanel className="max-w-xl" title="Join a private hunt">
          <form className="section-body grid gap-3" action={register.bind(null, null)}>
            <label className="grid gap-2">Session ID<input name="sessionId" className="form-field" required maxLength={36} /></label>
            <label className="grid gap-2">Invitation code<input name="inviteCode" className="form-field" required maxLength={64} /></label>
            <button className="button">Join private hunt</button>
          </form>
        </SectionPanel>
      </div>
    </>
  );
}
