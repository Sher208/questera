import { randomBytes } from 'node:crypto';
import {
  BadRequestException, Body, ConflictException, Controller, Header, Headers,
  NotFoundException, Param, ParseUUIDPipe, Post,
} from '@nestjs/common';
import { createTeamSchema, joinTeamSchema } from '@questera/contracts';
import { DatabaseService } from './database.service.js';
import { ProfileService } from './profile.service.js';
import { inviteDigest, lockSession, requireRegistrationOpen, teamRosterLocked } from './session-policy.js';
import type { GameSession, Prisma } from './generated/prisma/client.js';

@Controller({ path: 'sessions/:sessionId/teams', version: '1' })
export class SessionTeamController {
  constructor(private readonly db: DatabaseService, private readonly profiles: ProfileService) {}

  @Post()
  @Header('Cache-Control', 'private, no-store')
  async create(
    @Headers('authorization') auth: string | undefined,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() body: unknown,
  ) {
    const parsed = createTeamSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Enter a team name of up to 60 characters.');
    const { name } = parsed.data;
    return this.withRegistration(auth, sessionId, async (tx, session, registration) => {
      if (registration.teamId) {
        const current = await tx.sessionTeam.findUniqueOrThrow({
          where: { sessionId_id: { sessionId, id: registration.teamId } },
        });
        if (current.captainId === registration.playerId && current.name === name) return { id: current.id };
        throw new ConflictException('You already have a team.');
      }
      const now = new Date();
      requireRegistrationOpen(session, now);
      const team = await tx.sessionTeam.create({
        data: { sessionId, captainId: registration.playerId, name, createdAt: now }, select: { id: true },
      });
      await tx.sessionRegistration.update({
        where: { sessionId_playerId: { sessionId, playerId: registration.playerId } }, data: { teamId: team.id },
      });
      return team;
    });
  }

  @Post('invitations')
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

  @Post('join')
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
      await tx.sessionRegistration.update({
        where: { sessionId_playerId: { sessionId, playerId: registration.playerId } }, data: { teamId: team.id },
      });
      return { id: team.id };
    });
  }

  private async withRegistration<T>(auth: string | undefined, sessionId: string, work: (
    tx: Prisma.TransactionClient, session: GameSession, registration: { playerId: string; teamId: string | null },
  ) => Promise<T>) {
    const { id: playerId } = await this.profiles.getProfile(auth);
    return this.db.$transaction(async tx => {
      const session = await lockSession(tx, sessionId, 'write');
      if (session?.format !== 'TEAM') throw new NotFoundException();
      const registration = await tx.sessionRegistration.findUnique({ where: { sessionId_playerId: { sessionId, playerId } } });
      if (!registration) throw new NotFoundException();
      return work(tx, session, registration);
    });
  }
}
