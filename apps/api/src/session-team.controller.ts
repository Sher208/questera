import { randomBytes } from 'node:crypto';
import {
  BadRequestException, Body, ConflictException, Controller, Get, Header, Headers,
  NotFoundException, Param, ParseUUIDPipe, Post, Query,
} from '@nestjs/common';
import {
  createTeamSchema, experienceDraftSchema, joinTeamSchema, respondToTeamRequestSchema,
  searchTeamPlayersSchema, sendTeamRequestsSchema,
} from '@questera/contracts';
import { DatabaseService } from './database.service.js';
import { ProfileService } from './profile.service.js';
import { inviteDigest, lockSession, registrationOpen, requireRegistrationOpen, teamRosterLocked } from './session-policy.js';
import type { GameSession, Prisma, SessionRegistration } from './generated/prisma/client.js';

function allowsNewRegistration(session: GameSession) {
  return session.visibility === 'PUBLIC' && !session.unlistedAt;
}

function eligiblePlayers(session: GameSession, captainId: string): Prisma.UserWhereInput {
  return {
    id: { not: captainId },
    identities: { some: { revokedAt: null } },
    registrations: {
      none: { sessionId: session.id, teamId: { not: null } },
      ...(!allowsNewRegistration(session) && { some: { sessionId: session.id } }),
    },
  };
}

@Controller({ path: 'sessions', version: '1' })
export class SessionTeamController {
  constructor(private readonly db: DatabaseService, private readonly profiles: ProfileService) {}

  @Post(':sessionId/teams')
  @Header('Cache-Control', 'private, no-store')
  async create(
    @Headers('authorization') auth: string | undefined,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() body: unknown,
  ) {
    const parsed = createTeamSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Enter a valid team name and select up to 10 players.');
    const { name, recipientIds } = parsed.data;
    return this.withRegistration(auth, sessionId, async (tx, session, registration) => {
      if (registration.teamId) {
        const current = await tx.sessionTeam.findUniqueOrThrow({
          where: { sessionId_id: { sessionId, id: registration.teamId } },
        });
        if (current.captainId !== registration.playerId || current.name !== name) {
          throw new ConflictException('You already have a team.');
        }
        if (recipientIds.length > 0) {
          const sent = await tx.sessionTeamRequest.count({
            where: { sessionId, teamId: current.id, recipientId: { in: recipientIds } },
          });
          if (sent !== recipientIds.length) {
            throw new ConflictException('Your team already exists. Use Invite players to send new requests.');
          }
        }
        return { id: current.id };
      }
      const now = new Date();
      requireRegistrationOpen(session, now);
      const team = await tx.sessionTeam.create({
        data: { sessionId, captainId: registration.playerId, name, createdAt: now }, select: { id: true },
      });
      await this.sendRequests(tx, session, team.id, registration.playerId, recipientIds);
      await this.joinRoster(tx, sessionId, team.id, registration.playerId, now, registration);
      return team;
    });
  }

  @Post(':sessionId/teams/invitations')
  @Header('Cache-Control', 'private, no-store')
  async invite(
    @Headers('authorization') auth: string | undefined,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ) {
    return this.withRegistration(auth, sessionId, async (tx, session, registration) => {
      const team = await tx.sessionTeam.findUnique({
        where: { sessionId_captainId: { sessionId, captainId: registration.playerId } },
        include: { run: { select: { id: true } } },
      });
      if (!team) throw new NotFoundException();
      const now = new Date();
      requireRegistrationOpen(session, now);
      if (teamRosterLocked(session, team, now)) throw new ConflictException('This team roster is locked.');
      const inviteCode = randomBytes(32).toString('hex');
      await tx.sessionTeam.update({
        where: { sessionId_id: { sessionId, id: team.id } }, data: { inviteDigest: inviteDigest(inviteCode) },
      });
      return { inviteCode };
    });
  }

  @Post(':sessionId/teams/join')
  @Header('Cache-Control', 'private, no-store')
  async join(
    @Headers('authorization') auth: string | undefined,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() body: unknown,
  ) {
    const parsed = joinTeamSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Enter a valid team invitation code.');
    const { inviteCode } = parsed.data;
    return this.withRegistration(auth, sessionId, async (tx, session, registration) => {
      const team = await tx.sessionTeam.findUnique({
        where: { sessionId, inviteDigest: inviteDigest(inviteCode) },
        include: { run: { select: { id: true } } },
      });
      if (!team) throw new NotFoundException();
      if (registration.teamId === team.id) return { id: team.id };
      if (registration.teamId) throw new ConflictException('You already have a team.');
      const now = new Date();
      requireRegistrationOpen(session, now);
      if (teamRosterLocked(session, team, now)) throw new ConflictException('This team roster is locked.');
      await this.joinRoster(tx, sessionId, team.id, registration.playerId, now, registration);
      return { id: team.id };
    });
  }

  @Get(':sessionId/teams/players')
  @Header('Cache-Control', 'private, no-store')
  async searchPlayers(
    @Headers('authorization') auth: string | undefined,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Query('search') search: unknown,
  ) {
    const { id: playerId } = await this.profiles.getProfile(auth);
    const parsed = searchTeamPlayersSchema.safeParse(search);
    if (!parsed.success) throw new BadRequestException('Enter 2 to 80 characters to search for a player.');
    const registration = await this.db.sessionRegistration.findUnique({
      where: { sessionId_playerId: { sessionId, playerId } },
      include: { session: true, ledTeam: { include: { run: { select: { id: true } } } } },
    });
    if (registration?.session.format !== 'TEAM') throw new NotFoundException();
    const { session, ledTeam } = registration;
    const now = new Date();
    requireRegistrationOpen(session, now);
    if (registration.teamId && (!ledTeam || teamRosterLocked(session, ledTeam, now))) throw new NotFoundException();

    return this.db.user.findMany({
      where: {
        ...eligiblePlayers(session, playerId),
        displayName: { contains: parsed.data.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' },
        ...(ledTeam && { teamRequests: { none: { sessionId, teamId: ledTeam.id } } }),
      },
      select: { id: true, displayName: true },
      orderBy: [{ displayName: 'asc' }, { id: 'asc' }],
      take: 20,
    });
  }

  @Post(':sessionId/teams/requests')
  @Header('Cache-Control', 'private, no-store')
  async requestPlayers(
    @Headers('authorization') auth: string | undefined,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() body: unknown,
  ) {
    const parsed = sendTeamRequestsSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Select 1 to 10 players to invite.');
    return this.withRegistration(auth, sessionId, async (tx, session, { playerId }) => {
      const team = await tx.sessionTeam.findUnique({
        where: { sessionId_captainId: { sessionId, captainId: playerId } },
        include: { run: { select: { id: true } } },
      });
      if (!team) throw new NotFoundException();
      const now = new Date();
      requireRegistrationOpen(session, now);
      if (teamRosterLocked(session, team, now)) throw new ConflictException('This team roster is locked.');
      const sent = await this.sendRequests(tx, session, team.id, playerId, parsed.data.recipientIds);
      return { sent };
    });
  }

  @Get('team-requests')
  @Header('Cache-Control', 'private, no-store')
  async incomingRequests(@Headers('authorization') auth: string | undefined) {
    const { id: recipientId } = await this.profiles.getProfile(auth);
    const requests = await this.db.sessionTeamRequest.findMany({
      where: { recipientId, status: 'PENDING' },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      include: { team: { include: {
        run: { select: { id: true } },
        captain: { select: { player: { select: { displayName: true } } } },
        session: { include: {
          registrations: { where: { playerId: recipientId }, select: { teamId: true } },
          version: { select: { snapshot: true } },
        } },
      } } },
    });
    const now = new Date();
    return requests.flatMap(({ id, sessionId, team }) => {
      const { session } = team;
      const registration = session.registrations[0];
      if (!registrationOpen(session, now) || teamRosterLocked(session, team, now) ||
        registration?.teamId || (!registration && !allowsNewRegistration(session))) return [];
      return [{
        id, sessionId, teamName: team.name, startsAt: session.startsAt,
        huntTitle: experienceDraftSchema.parse(session.version.snapshot).title,
        captainName: team.captain.player.displayName ?? 'Player',
      }];
    });
  }

  @Post(':sessionId/teams/requests/:requestId')
  @Header('Cache-Control', 'private, no-store')
  async respond(
    @Headers('authorization') auth: string | undefined,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @Body() body: unknown,
  ) {
    const parsed = respondToTeamRequestSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Choose to accept or decline the request.');
    const status = parsed.data.decision === 'ACCEPT' ? 'ACCEPTED' : 'DECLINED';
    return this.withSession(auth, sessionId, async (tx, session, playerId) => {
      const request = await tx.sessionTeamRequest.findUnique({
        where: { id: requestId, sessionId, recipientId: playerId },
        include: { team: { include: { run: { select: { id: true } } } } },
      });
      if (!request) throw new NotFoundException();
      if (request.status === status) return { status };
      if (request.status !== 'PENDING') throw new ConflictException('This request is no longer pending.');
      if (status === 'DECLINED') {
        await tx.sessionTeamRequest.update({ where: { id: requestId }, data: { status } });
        return { status };
      }

      const now = new Date();
      requireRegistrationOpen(session, now);
      if (teamRosterLocked(session, request.team, now)) throw new ConflictException('This team roster is locked.');
      const registration = await tx.sessionRegistration.findUnique({
        where: { sessionId_playerId: { sessionId, playerId } },
      });
      if (registration?.teamId) throw new ConflictException('You already have a team.');
      if (!registration) {
        if (!allowsNewRegistration(session)) throw new NotFoundException();
        const occupied = await tx.sessionRegistration.count({ where: { sessionId } });
        if (occupied >= session.capacity) throw new ConflictException('This hunt is full.');
      }
      await this.joinRoster(tx, sessionId, request.teamId, playerId, now, registration);
      return { status };
    });
  }

  private async sendRequests(
    tx: Prisma.TransactionClient, session: GameSession, teamId: string, captainId: string, recipientIds: string[],
  ) {
    if (recipientIds.length === 0) return 0;
    const sessionId = session.id;
    const existing = await tx.sessionTeamRequest.findMany({
      where: { sessionId, teamId, recipientId: { in: recipientIds } }, select: { recipientId: true },
    });
    const previouslyInvited = new Set(existing.map(({ recipientId }) => recipientId));
    const newRecipients = recipientIds.filter(id => !previouslyInvited.has(id));
    if (newRecipients.length === 0) return 0;
    const eligible = await tx.user.count({
      where: { AND: [eligiblePlayers(session, captainId), { id: { in: newRecipients } }] },
    });
    if (eligible !== newRecipients.length) throw new ConflictException('Some selected players are no longer available to invite.');
    const { count } = await tx.sessionTeamRequest.createMany({
      data: newRecipients.map(recipientId => ({ sessionId, teamId, recipientId })),
    });
    return count;
  }

  private async joinRoster(
    tx: Prisma.TransactionClient, sessionId: string, teamId: string, playerId: string, now: Date,
    registration: SessionRegistration | null,
  ) {
    if (registration) {
      await tx.sessionRegistration.update({
        where: { sessionId_playerId: { sessionId, playerId } }, data: { teamId },
      });
    } else {
      await tx.sessionRegistration.create({ data: { sessionId, teamId, playerId, registeredAt: now } });
    }
    const pending = { sessionId, recipientId: playerId, status: 'PENDING' } as const;
    await tx.sessionTeamRequest.updateMany({ where: { ...pending, teamId }, data: { status: 'ACCEPTED' } });
    await tx.sessionTeamRequest.updateMany({ where: { ...pending, teamId: { not: teamId } }, data: { status: 'UNAVAILABLE' } });
  }

  private withRegistration<T>(auth: string | undefined, sessionId: string, work: (
    tx: Prisma.TransactionClient, session: GameSession, registration: SessionRegistration,
  ) => Promise<T>) {
    return this.withSession(auth, sessionId, async (tx, session, playerId) => {
      const registration = await tx.sessionRegistration.findUnique({ where: { sessionId_playerId: { sessionId, playerId } } });
      if (!registration) throw new NotFoundException();
      return work(tx, session, registration);
    });
  }

  private async withSession<T>(auth: string | undefined, sessionId: string, work: (
    tx: Prisma.TransactionClient, session: GameSession, playerId: string,
  ) => Promise<T>) {
    const { id: playerId } = await this.profiles.getProfile(auth);
    return this.db.$transaction(async tx => {
      const session = await lockSession(tx, sessionId, 'write');
      if (session?.format !== 'TEAM') throw new NotFoundException();
      return work(tx, session, playerId);
    });
  }
}
