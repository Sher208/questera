import { CalendarDays, ClipboardList, Users } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  respondToTeamRequestSchema, searchTeamPlayersSchema,
  type Competition, type IncomingTeamRequest, type Participation, type SessionStatus, type TeamRequestStatus,
} from '@questera/contracts';
import { gameRequest } from '../game-api';
import { HuntCard } from '../hunt-card';
import { EmptyCard, PageHeading, SectionPanel } from '../page-ui';
import { SubmitButton } from '../submit-button';
import { TeamInviteForm, type InviteState } from './team-invite-form';
import { TeamPlayerForm, type PlayerSearch, type TeamRequestFeedback } from './team-player-form';
import { TeamRequestResponse } from './team-request-response';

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
  sentRequests: { id: string; displayName: string; status: TeamRequestStatus }[];
  canFormTeam: boolean;
  registeredPlayersOnly: boolean;
};

const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
const requestStatus: Record<TeamRequestStatus, string> = {
  PENDING: 'Pending', ACCEPTED: 'Accepted', DECLINED: 'Declined', UNAVAILABLE: 'Unavailable',
};

function huntPriority(hunt: Hunt) {
  if (hunt.status === 'ACTIVE' && !hunt.completed) return 0;
  return hunt.status === 'UPCOMING' ? 1 : 2;
}

async function openHunt(sessionId: string) {
  'use server';
  const response = await gameRequest(`challenge-runs/sessions/${encodeURIComponent(sessionId)}`, {});
  if (!response.ok) redirect('/my-hunts?unavailable=1');
  const { id }: { id: string } = await response.json();
  redirect(`/play/${id}`);
}

async function joinTeam(sessionId: string, form: FormData) {
  'use server';
  const code = form.get('inviteCode');
  const response = await gameRequest(`sessions/${encodeURIComponent(sessionId)}/teams/join`, {
    inviteCode: typeof code === 'string' ? code.trim().toLowerCase() : '',
  });
  redirect(response.ok ? '/my-hunts' : `/my-hunts?teamError=${encodeURIComponent(sessionId)}`);
}

async function searchPlayers(sessionId: string, _state: PlayerSearch, form: FormData): Promise<PlayerSearch> {
  'use server';
  const search = searchTeamPlayersSchema.safeParse(form.get('search'));
  if (!search.success) return { error: 'Enter 2 to 80 characters of the player’s display name.' };
  const response = await gameRequest(`sessions/${encodeURIComponent(sessionId)}/teams/players?${new URLSearchParams({ search: search.data })}`);
  if (!response.ok) return { error: 'Couldn’t search for players. Team registration may be closed.' };
  return { players: await response.json() };
}

async function teamRequestError(response: Response, fallback: string): Promise<TeamRequestFeedback> {
  if (response.status === 400 || response.status === 409) {
    const result = await response.json().catch(() => null);
    if (typeof result?.message === 'string') return { error: result.message };
  }
  return { error: fallback };
}

async function saveTeamPlayers(sessionId: string, create: boolean, _state: TeamRequestFeedback, form: FormData) {
  'use server';
  const path = `sessions/${encodeURIComponent(sessionId)}/teams`;
  const recipientIds = form.getAll('recipientId');
  const response = create
    ? await gameRequest(path, { name: form.get('name'), recipientIds })
    : await gameRequest(`${path}/requests`, { recipientIds });
  if (!response.ok) return teamRequestError(response, create ? 'Couldn’t create your team.' : 'Couldn’t send the team requests.');
  redirect('/my-hunts');
}

async function respondToRequest(request: Pick<IncomingTeamRequest, 'id' | 'sessionId'>, _state: TeamRequestFeedback, form: FormData) {
  'use server';
  const decision = respondToTeamRequestSchema.safeParse({ decision: form.get('decision') });
  if (!decision.success) return { error: 'Choose Accept or Decline.' };
  const response = await gameRequest(`sessions/${request.sessionId}/teams/requests/${request.id}`, decision.data);
  if (!response.ok) return teamRequestError(response, 'This request is no longer available.');
  redirect('/my-hunts');
}

async function invite(sessionId: string): Promise<InviteState> {
  'use server';
  const response = await gameRequest(`sessions/${encodeURIComponent(sessionId)}/teams/invitations`, {});
  if (!response.ok) return { error: 'Couldn’t create a team code. Your team may be locked.' };
  return response.json();
}

export default async function MyHunts({ searchParams }: {
  searchParams: Promise<{ unavailable?: string; teamError?: string }>;
}) {
  const [huntsResponse, requestsResponse] = await Promise.all([
    gameRequest('sessions/mine'), gameRequest('sessions/team-requests'),
  ]);
  if (!huntsResponse.ok || !requestsResponse.ok) throw new Error('Unable to load your hunts.');
  const hunts: Hunt[] = await huntsResponse.json();
  const requests: IncomingTeamRequest[] = await requestsResponse.json();
  const registeredSessions = new Set(hunts.map(({ id }) => id));
  const { unavailable, teamError } = await searchParams;
  return (
    <>
      <PageHeading title="My Hunts" description="Manage your teams and continue your registered hunts."
        action={<Link className="button-secondary" href="/explore">Find a hunt</Link>} />
      <dl className="player-summary" aria-label="Your hunt summary">
        <div><dt>In progress</dt><dd>{hunts.filter(hunt => hunt.status === 'ACTIVE' && !hunt.completed).length}</dd></div>
        <div><dt>Upcoming</dt><dd>{hunts.filter(hunt => hunt.status === 'UPCOMING').length}</dd></div>
        <div><dt>Completed</dt><dd>{hunts.filter(hunt => hunt.completed).length}</dd></div>
      </dl>
      {unavailable && <p role="alert" className="hunt-feedback mb-4">This hunt is unavailable. Check the start and end times.</p>}
      {requests.length > 0 && (
        <div className="mb-4">
          <SectionPanel title="Team requests">
            <ul className="section-body grid gap-3 text-sm">
              {requests.map(({ id, sessionId, huntTitle, startsAt, teamName, captainName }) => (
                <li key={id} className="grid gap-2 rounded-xl border border-line p-3">
                  <p className="wrap-break-word"><strong>{captainName}</strong> invited you to join <strong>{teamName}</strong>.</p>
                  <p className="wrap-break-word text-muted">
                    {huntTitle} · <time dateTime={startsAt}>{date.format(new Date(startsAt))} IST</time>
                  </p>
                  {!registeredSessions.has(sessionId) && <p>Accepting also registers you for this hunt.</p>}
                  <TeamRequestResponse respond={respondToRequest.bind(null, { id, sessionId })} />
                </li>
              ))}
            </ul>
          </SectionPanel>
        </div>
      )}
      <section aria-labelledby="registered-hunts" className="grid gap-3">
        <h2 id="registered-hunts" className="section-heading">Registered hunts</h2>
        {hunts.length === 0 ? (
          <EmptyCard icon={ClipboardList} title="No registered hunts yet"
            action={<Link className="button-secondary shrink-0" href="/explore">Explore hunts</Link>}>
            Once you register, you can find your hunt and team here.
          </EmptyCard>
        ) : (
          <div className="hunt-grid items-start">
            {hunts.toSorted((a, b) => huntPriority(a) - huntPriority(b)).map((hunt, index) => {
              const cancelled = hunt.status === 'CANCELLED';
              const closed = hunt.status === 'CLOSED';
              const available = hunt.status === 'ACTIVE';
              const status = cancelled ? 'Cancelled' : hunt.completed ? 'Completed' : closed ? 'Closed' : available ? 'In progress' : 'Upcoming';
              const tone = cancelled ? 'warning' : hunt.completed ? 'success' : available ? 'accent' : 'neutral';
              const joinFailed = teamError === hunt.id;
              const showStandings = hunt.competition === 'FASTEST_FINISH' && (closed || hunt.completed);
              const canStart = available && (hunt.format === 'SOLO' || hunt.team);
              return (
                <HuntCard sessionId={hunt.id} title={hunt.title} status={status} tone={tone} key={hunt.id}
                  eager={index === 0 && requests.length === 0} active={available && !hunt.completed} anchor
                  footer={!cancelled && (hunt.runId || canStart || showStandings) ? (
                    <div className="flex flex-wrap gap-2">
                      {hunt.runId ? (
                        <Link className={hunt.completed || closed ? 'button-secondary' : 'button'} href={`/play/${hunt.runId}`}>
                          {hunt.completed ? 'View result' : closed ? 'View progress' : 'Resume hunt'}
                        </Link>
                      ) : canStart && (
                        <form action={openHunt.bind(null, hunt.id)}>
                          <SubmitButton pendingLabel="Starting…">Start hunt</SubmitButton>
                        </form>
                      )}
                      {showStandings && (
                        <Link className="button-secondary" href={`/my-hunts/${hunt.id}/results`}>Standings</Link>
                      )}
                    </div>
                  ) : undefined}>
                  <ul className="hunt-meta">
                    <li><CalendarDays aria-hidden="true" /><time dateTime={hunt.startsAt}>{date.format(new Date(hunt.startsAt))} IST</time></li>
                    <li><Users aria-hidden="true" /><span>{hunt.format === 'TEAM' ? 'Team' : 'Solo'}</span></li>
                  </ul>
                  {hunt.format === 'TEAM' && !cancelled && (
                    <div className="text-sm">
                      {hunt.team ? (
                        <div className="grid gap-2">
                          <p className="wrap-break-word font-semibold">{hunt.team.name}</p>
                          <p className="wrap-break-word text-muted">{hunt.team.members.join(', ')}</p>
                          {hunt.team.locked && <p className="text-muted">Team is locked</p>}
                          {hunt.team.captain && !hunt.team.locked && (
                            <>
                              <details className="rounded-xl border border-line px-3">
                                <summary className="cursor-pointer py-3 font-semibold">Invite players</summary>
                                <TeamPlayerForm key={hunt.sentRequests.length}
                                  registeredPlayersOnly={hunt.registeredPlayersOnly}
                                  search={searchPlayers.bind(null, hunt.id)} submit={saveTeamPlayers.bind(null, hunt.id, false)} />
                              </details>
                              <details className="rounded-xl border border-line px-3">
                                <summary className="cursor-pointer py-3 font-semibold">Share a team code</summary>
                                <div className="pb-3"><TeamInviteForm invite={invite.bind(null, hunt.id)} /></div>
                              </details>
                            </>
                          )}
                          {hunt.sentRequests.length > 0 && (
                            <div className="grid gap-1">
                              <p className="font-medium">Sent requests</p>
                              <ul className="grid gap-1 text-muted">
                                {hunt.sentRequests.map(({ id, displayName, status }) => (
                                  <li className="flex flex-wrap justify-between gap-x-2" key={id}>
                                    <span className="wrap-break-word">{displayName}</span><span>{requestStatus[status]}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      ) : hunt.canFormTeam ? (
                        <div className="grid gap-3">
                          <p>You’re registered for the hunt. Choose a team to play.</p>
                          <details name={`team-${hunt.id}`} className="rounded-xl border border-line px-3">
                            <summary className="cursor-pointer py-3 font-semibold">Start a team</summary>
                            <TeamPlayerForm create registeredPlayersOnly={hunt.registeredPlayersOnly}
                              search={searchPlayers.bind(null, hunt.id)} submit={saveTeamPlayers.bind(null, hunt.id, true)} />
                          </details>
                          <details name={`team-${hunt.id}`} open={joinFailed} className="rounded-xl border border-line px-3">
                            <summary className="cursor-pointer py-3 font-semibold">Join a friend’s team</summary>
                            <form className="grid gap-2 pb-3" action={joinTeam.bind(null, hunt.id)}>
                              {joinFailed && <p role="alert" className="hunt-feedback">Couldn’t join. Ask your friend for their current team code.</p>}
                              <label className="grid gap-1.5 font-medium">Team code from your friend
                                <input className="form-field font-normal" name="inviteCode" maxLength={64} autoCapitalize="none" autoComplete="off" spellCheck={false} required />
                              </label>
                              <SubmitButton className="button-secondary justify-self-start" pendingLabel="Joining…">Join team</SubmitButton>
                            </form>
                          </details>
                        </div>
                      ) : <p className="text-muted">Team registration is closed.</p>}
                    </div>
                  )}
                </HuntCard>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
