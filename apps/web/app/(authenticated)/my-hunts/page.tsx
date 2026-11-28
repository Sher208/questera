import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Competition, Participation, SessionStatus } from '@questera/contracts';
import { gameRequest } from '../game-api';
import { EmptyState, PageHeading, SectionPanel, StatusBadge } from '../page-ui';
import { TeamInviteForm, type InviteState } from './team-invite-form';

type Hunt = {
  id: string;
  title: string;
  startsAt: string;
  status: SessionStatus;
  completed: boolean;
  runId: string | null;
  format: Participation;
  competition: Competition;
  team: { name: string; captain: boolean; locked: boolean; members: string[] } | null;
  canFormTeam: boolean;
};

const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });

async function openHunt(sessionId: string) {
  'use server';
  const response = await gameRequest(`challenge-runs/sessions/${encodeURIComponent(sessionId)}`, {});
  if (!response.ok) redirect('/my-hunts?unavailable=1');
  const { id }: { id: string } = await response.json();
  redirect(`/play/${id}`);
}

async function changeTeam(sessionId: string, operation: 'create' | 'join', form: FormData) {
  'use server';
  const path = `sessions/${encodeURIComponent(sessionId)}/teams`;
  const code = form.get('inviteCode');
  const response = operation === 'create'
    ? await gameRequest(path, { name: form.get('name') })
    : await gameRequest(`${path}/join`, { inviteCode: typeof code === 'string' ? code.trim().toLowerCase() : '' });
  redirect(response.ok ? '/my-hunts' : `/my-hunts?teamError=${encodeURIComponent(sessionId)}&teamAction=${operation}`);
}

async function invite(sessionId: string): Promise<InviteState> {
  'use server';
  const response = await gameRequest(`sessions/${encodeURIComponent(sessionId)}/teams/invitations`, {});
  if (!response.ok) return { error: 'Couldn’t create a team code. Your team may be locked.' };
  return response.json();
}

export default async function MyHunts({ searchParams }: {
  searchParams: Promise<{ unavailable?: string; teamError?: string; teamAction?: string }>;
}) {
  const response = await gameRequest('sessions/mine');
  if (!response.ok) throw new Error('Unable to load your hunts.');
  const hunts: Hunt[] = await response.json();
  const { unavailable, teamError, teamAction } = await searchParams;
  return (
    <>
      <PageHeading title="My Hunts" />
      {unavailable && <p role="alert" className="hunt-feedback mb-4">This hunt is unavailable. Check the start and end times.</p>}
      {hunts.length === 0 && <SectionPanel title="Registered hunts"><EmptyState>No registered hunts yet. <Link className="font-semibold text-accent" href="/explore">Explore public hunts</Link>.</EmptyState></SectionPanel>}
      <div className="grid gap-4 sm:grid-cols-2">
        {hunts.map((hunt) => {
          const cancelled = hunt.status === 'CANCELLED';
          const closed = hunt.status === 'CLOSED';
          const available = hunt.status === 'ACTIVE';
          const status = cancelled ? 'Cancelled' : hunt.completed ? 'Completed' : closed ? 'Closed' : available ? 'In progress' : 'Upcoming';
          const tone = cancelled ? 'warning' : hunt.completed ? 'success' : available ? 'accent' : 'neutral';
          const failedAction = teamError === hunt.id ? teamAction : undefined;
          return (
            <SectionPanel title={hunt.title} key={hunt.id}>
              <div className="section-body grid gap-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge tone={tone}>{status}</StatusBadge>
                  <time className="text-muted" dateTime={hunt.startsAt}>{date.format(new Date(hunt.startsAt))} IST</time>
                </div>
                {hunt.format === 'TEAM' && !cancelled && (
                  hunt.team ? (
                    <div className="grid gap-2">
                      <p className="wrap-break-word font-semibold">{hunt.team.name}</p>
                      <p className="wrap-break-word text-muted">{hunt.team.members.join(', ')}</p>
                      {hunt.team.locked ? <p className="text-muted">Team is locked</p> :
                        hunt.team.captain && <TeamInviteForm invite={invite.bind(null, hunt.id)} />}
                    </div>
                  ) : hunt.canFormTeam ? (
                    <div className="grid gap-3">
                      <p>You’re registered for the hunt. Choose a team to play.</p>
                      <details name={`team-${hunt.id}`} open={failedAction === 'create'} className="rounded-xl border border-line px-3">
                        <summary className="cursor-pointer py-3 font-semibold">Start a team</summary>
                        <form className="grid gap-2 pb-3" action={changeTeam.bind(null, hunt.id, 'create')}>
                          {failedAction === 'create' && <p role="alert" className="hunt-feedback">Couldn’t create a team. Check the name and try again.</p>}
                          <label className="grid gap-1.5 font-medium">Team name
                            <input className="form-field font-normal" name="name" maxLength={60} required />
                          </label>
                          <button className="button-secondary justify-self-start">Create team</button>
                        </form>
                      </details>
                      <details name={`team-${hunt.id}`} open={failedAction === 'join'} className="rounded-xl border border-line px-3">
                        <summary className="cursor-pointer py-3 font-semibold">Join a friend’s team</summary>
                        <form className="grid gap-2 pb-3" action={changeTeam.bind(null, hunt.id, 'join')}>
                          {failedAction === 'join' && <p role="alert" className="hunt-feedback">Couldn’t join. Ask your friend for their current team code.</p>}
                          <label className="grid gap-1.5 font-medium">Team code from your friend
                            <input className="form-field font-normal" name="inviteCode" maxLength={64} autoCapitalize="none" autoComplete="off" spellCheck={false} required />
                          </label>
                          <button className="button-secondary justify-self-start">Join team</button>
                        </form>
                      </details>
                    </div>
                  ) : <p className="text-muted">Team registration is closed.</p>
                )}
                {!cancelled && (
                  <div className="flex flex-wrap gap-2">
                    {hunt.runId ? (
                      <Link className={hunt.completed || closed ? 'button-secondary' : 'button'} href={`/play/${hunt.runId}`}>
                        {hunt.completed ? 'View result' : closed ? 'View progress' : 'Resume hunt'}
                      </Link>
                    ) : available && (hunt.format === 'SOLO' || hunt.team) && (
                      <form action={openHunt.bind(null, hunt.id)}>
                        <button className="button">Start hunt</button>
                      </form>
                    )}
                    {hunt.competition === 'FASTEST_FINISH' && (closed || hunt.completed) && (
                      <Link className="button-secondary" href={`/my-hunts/${hunt.id}/results`}>Standings</Link>
                    )}
                  </div>
                )}
              </div>
            </SectionPanel>
          );
        })}
      </div>
    </>
  );
}
