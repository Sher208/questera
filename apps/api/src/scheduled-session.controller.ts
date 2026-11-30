import type { IncomingMessage } from 'node:http';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException, Body, ConflictException, Controller, Get, Header, Headers,
  NotFoundException, Param, ParseUUIDPipe, Post, Query, Req, Sse, StreamableFile,
} from '@nestjs/common';
import { experienceDraftSchema, progressionState, registerSessionSchema, scheduleSessionSchema,
  type HostedActivity, type HostedSession, type HostedSessionSnapshot } from '@questera/contracts';
import { DatabaseService } from './database.service.js';
import type { GameSession, Prisma } from './generated/prisma/client.js';
import { PhotoStorageService } from './photo-storage.service.js';
import { snapshotEvents } from './snapshot-events.js';
import { ProfileService } from './profile.service.js';
import { inviteDigest, lockSession, registrationOpen, requireRegistrationOpen, reviewEndsAt, sessionStatus, teamRosterLocked } from './session-policy.js';
import { sessionRoster, standingsFor } from './session-standings.js';

function hostedSession(session: GameSession, title: string, registeredPlayers: number, now: Date): HostedSession {
  const deadline = reviewEndsAt(session);
  return {
    id: session.id, title, startsAt: session.startsAt.toISOString(), endsAt: session.endsAt.toISOString(),
    status: sessionStatus(session, now), visibility: session.visibility, format: session.format,
    competition: session.competition, capacity: session.capacity, registeredPlayers,
    reviewEndsAt: deadline.toISOString(), reviewOpen: !session.cancelledAt && now < deadline,
  };
}

@Controller({ path: 'sessions', version: '1' })
export class ScheduledSessionController {
  constructor(private readonly db: DatabaseService, private readonly profiles: ProfileService, private readonly photos: PhotoStorageService) {}

  @Post()
  @Header('Cache-Control', 'private, no-store')
  async schedule(@Headers('authorization') auth: string | undefined, @Body() body: unknown) {
    const { id: hostId } = await this.profiles.getProfile(auth);
    const parsed = scheduleSessionSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Provide valid session details.');
    const { startsAt, endsAt, ...details } = parsed.data;
    const start = new Date(startsAt);
    const end = new Date(endsAt);
    if (start.getTime() <= Date.now() || end <= start) {
      throw new BadRequestException('Schedule a future start and a closing time after it.');
    }
    const experience = await this.db.experience.findFirst({
      where: { id: details.experienceId, ownerId: hostId, publishedVersion: { gt: 0 } },
      select: { publishedVersion: true },
    });
    if (!experience) throw new NotFoundException();
    const inviteCode = details.visibility === 'PRIVATE' ? randomBytes(32).toString('hex') : null;
    const { id } = await this.db.gameSession.create({
      data: {
        ...details, hostId, versionNumber: experience.publishedVersion, startsAt: start, endsAt: end,
        inviteDigest: inviteCode ? inviteDigest(inviteCode) : null,
      },
      select: { id: true },
    });
    return { id, inviteCode };
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async discover(
    @Headers('authorization') auth: string | undefined,
    @Query('after', new ParseUUIDPipe({ optional: true })) after?: string,
  ) {
    const { id: playerId } = await this.profiles.getProfile(auth);
    const cursor = after ? await this.db.gameSession.findFirst({
      where: { id: after, visibility: 'PUBLIC' },
      select: { id: true, startsAt: true },
    }) : null;
    if (after && !cursor) throw new NotFoundException();
    const now = new Date();
    const sessions = await this.db.gameSession.findMany({
      where: {
        visibility: 'PUBLIC', unlistedAt: null, cancelledAt: null,
        endsAt: { gt: now },
        ...(cursor && { OR: [
          { startsAt: { gt: cursor.startsAt } },
          { startsAt: cursor.startsAt, id: { gt: cursor.id } },
        ] }),
      },
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      take: 51,
      include: {
        version: { select: { snapshot: true, experience: { select: { city: { select: { name: true } } } } } },
        registrations: { where: { playerId }, select: { playerId: true } },
        _count: { select: { registrations: true } },
      },
    });
    const page = sessions.slice(0, 50);
    return {
      sessions: page.map(({ id, startsAt, endsAt, capacity, allowLateEntry, format, competition, version, registrations, _count }) => {
        const { title, meetingPoint } = experienceDraftSchema.parse(version.snapshot);
        return {
          id, title, city: version.experience.city.name, meetingPoint, startsAt, endsAt,
          registered: registrations.length > 0,
          registrationOpen: endsAt > now && (allowLateEntry || startsAt > now),
          format, competition, availableSeats: capacity - _count.registrations,
        };
      }),
      nextCursor: sessions.length > page.length ? page.at(-1)?.id : null,
    };
  }

  @Get('hosted')
  @Header('Cache-Control', 'private, no-store')
  async hosted(@Headers('authorization') auth: string | undefined) {
    const { id: hostId } = await this.profiles.getProfile(auth);
    const sessions = await this.db.gameSession.findMany({
      where: { hostId }, orderBy: { startsAt: 'desc' },
      include: { version: { select: { snapshot: true } }, _count: { select: { registrations: true } } },
    });
    const now = new Date();
    return sessions.map(session =>
      hostedSession(session, experienceDraftSchema.parse(session.version.snapshot).title, session._count.registrations, now));
  }

  @Get(':id/live')
  @Header('Cache-Control', 'private, no-store')
  async live(
    @Headers('authorization') auth: string | undefined,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const { id: hostId } = await this.profiles.getProfile(auth);
    return this.db.$transaction(tx => this.liveSnapshot(tx, id, hostId));
  }

  private async liveSnapshot(tx: Prisma.TransactionClient, id: string, hostId: string): Promise<HostedSessionSnapshot> {
    const session = await lockSession(tx, id, 'snapshot');
    if (!session || session.hostId !== hostId) throw new NotFoundException();
    const now = new Date();
    const { snapshot } = await tx.experienceVersion.findUniqueOrThrow({
      where: { experienceId_number: { experienceId: session.experienceId, number: session.versionNumber } },
      select: { snapshot: true },
    });
    const draft = experienceDraftSchema.parse(snapshot);
    const { title, meetingPoint, challenges } = draft;
    const referencePhotos = await tx.sessionReferencePhoto.findMany({
      where: { sessionId: id }, select: { challengeId: true, objectKey: true },
    });
    const references = new Map(referencePhotos.map(({ challengeId, objectKey }) => [
      challengeId, createHash('sha256').update(objectKey).digest('hex'),
    ]));
    const roster = await sessionRoster(tx, session);
    const registeredPlayers = await tx.sessionRegistration.count({ where: { sessionId: id } });
    const attempts = await tx.challengeAttempt.findMany({
      where: { run: { sessionId: id }, OR: [{ status: 'PENDING' }, { reviewedAt: { not: null } }, { photo: { isNot: null } }] },
      orderBy: [{ createdAt: 'asc' }, { runId: 'asc' }, { id: 'asc' }],
      include: {
        photo: { select: { attemptId: true } }, submittedBy: { select: { displayName: true } },
        run: { select: { team: { select: { name: true } } } },
      },
    });
    const summary = hostedSession(session, title, registeredPlayers, now);
    const activity = attempts.map(({ runId, id, run, submittedBy, challengeId, status, answer, photo, createdAt, reviewedAt, feedback }) => {
      const challenge = challenges.find(item => item.id === challengeId);
      const visibleStatus: HostedActivity['status'] = status === 'PENDING' && !summary.reviewOpen ? 'EXPIRED' : status;
      return { runId, id, challengeId, player: submittedBy.displayName, team: run.team?.name, challenge: challenge?.title,
        criteria: challenge?.criteria, status: visibleStatus, answer, hasPhoto: !!photo,
        createdAt: createdAt.toISOString(), reviewedAt: reviewedAt?.toISOString() ?? null, feedback };
    });
    return {
      ...summary, meetingPoint, total: challenges.length,
      unlisted: !!session.unlistedAt,
      registrationOpen: !session.unlistedAt && registrationOpen(session, now),
      standings: standingsFor(session, now, roster),
      roster: roster.map(({ id, name, members, run }) => {
        const state = run ? progressionState(draft, run.attempts) : null;
        const available = challenges.filter(item => ['AVAILABLE', 'PENDING_REVIEW'].includes(state?.states.get(item.id) ?? ''));
        return { id, name, members, started: !!run, completed: run?.position ?? 0,
          challenge: run?.completedAt ? 'Hunt complete' : available.length > 1 ? `${available.length} challenges open` : available[0]?.title };
      }),
      photoChallenges: challenges.filter(item => item.type === 'PHOTO' && item.mode === 'MANUAL').map(item => ({
        id: item.id, title: item.title, referenceVersion: references.get(item.id),
      })),
      queue: activity.filter(item => item.status === 'PENDING'),
      activity: activity.sort((a, b) => Date.parse(b.reviewedAt ?? b.createdAt) - Date.parse(a.reviewedAt ?? a.createdAt)).slice(0, 30).map(({ id, runId, player, team, challenge, status, createdAt, reviewedAt, feedback }) => ({
        id, runId, player, team, challenge, status, createdAt, reviewedAt, feedback,
      })),
    };
  }

  @Post(':id/reference-photos/:challengeId')
  @Header('Cache-Control', 'private, no-store')
  async saveReference(
    @Headers('authorization') auth: string | undefined,
    @Param('id', ParseUUIDPipe) sessionId: string,
    @Param('challengeId', ParseUUIDPipe) challengeId: string,
    @Req() request: IncomingMessage,
  ) {
    const { id: hostId } = await this.profiles.getProfile(auth);
    const session = await this.db.gameSession.findFirst({
      where: { id: sessionId, hostId },
      select: { version: { select: { snapshot: true } } },
    });
    if (!session) throw new NotFoundException();
    const { challenges } = experienceDraftSchema.parse(session.version.snapshot);
    if (!challenges.some(item => item.id === challengeId && item.type === 'PHOTO' && item.mode === 'MANUAL')) {
      throw new NotFoundException();
    }
    const { bytes } = await this.photos.decode(request);
    const objectKey = await this.photos.save(bytes);
    await this.db.sessionReferencePhoto.upsert({
      where: { sessionId_challengeId: { sessionId, challengeId } },
      create: { sessionId, challengeId, objectKey },
      update: { objectKey },
    });
    return { saved: true };
  }

  @Get(':id/reference-photos/:challengeId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async reference(
    @Headers('authorization') auth: string | undefined,
    @Param('id', ParseUUIDPipe) sessionId: string,
    @Param('challengeId', ParseUUIDPipe) challengeId: string,
  ) {
    const { id: hostId } = await this.profiles.getProfile(auth);
    const photo = await this.db.sessionReferencePhoto.findFirst({
      where: { sessionId, challengeId, session: { hostId } }, select: { objectKey: true },
    });
    if (!photo) throw new NotFoundException();
    return new StreamableFile(await this.photos.read(photo.objectKey), { type: 'image/jpeg' });
  }

  @Sse(':id/events')
  @Header('Cache-Control', 'private, no-store')
  async events(
    @Headers('authorization') auth: string | undefined,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return snapshotEvents(() => this.live(auth, id), await this.live(auth, id));
  }

  @Get('mine')
  @Header('Cache-Control', 'private, no-store')
  async mine(@Headers('authorization') auth: string | undefined) {
    const { id: playerId } = await this.profiles.getProfile(auth);
    const registrations = await this.db.sessionRegistration.findMany({
      where: { playerId },
      orderBy: [{ session: { startsAt: 'desc' } }, { sessionId: 'asc' }],
      include: {
        session: { include: { version: { select: { snapshot: true } } } },
        run: { select: { id: true, position: true, completedAt: true } },
        ledTeam: { select: { requests: {
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          select: { id: true, status: true, recipient: { select: { displayName: true } } },
        } } },
        team: { select: {
          name: true, createdAt: true, captainId: true, run: { select: { id: true, position: true, completedAt: true } },
          members: { orderBy: [{ registeredAt: 'asc' }, { playerId: 'asc' }], select: { player: { select: { displayName: true } } } },
        } },
      },
    });
    const now = new Date();
    return registrations.map(({ session, run: soloRun, team, ledTeam }) => {
      const { title } = experienceDraftSchema.parse(session.version.snapshot);
      const run = soloRun ?? team?.run;
      const status = sessionStatus(session, now);
      const locked = team ? teamRosterLocked(session, team, now) : false;
      return {
        id: session.id, title, startsAt: session.startsAt, endsAt: session.endsAt,
        status, format: session.format, competition: session.competition, reviewEndsAt: reviewEndsAt(session),
        completed: !!run?.completedAt,
        runId: run?.id ?? null,
        team: team && {
          name: team.name, captain: team.captainId === playerId, locked,
          members: team.members.map(({ player }) => player.displayName ?? 'Player'),
        },
        sentRequests: ledTeam?.requests.map(({ id, status, recipient }) => ({
          id, displayName: recipient.displayName ?? 'Player',
          status: locked && status === 'PENDING' ? 'UNAVAILABLE' : status,
        })) ?? [],
        canFormTeam: session.format === 'TEAM' && !team && registrationOpen(session, now),
        registeredPlayersOnly: session.visibility === 'PRIVATE' || !!session.unlistedAt,
      };
    });
  }

  @Get(':id/results')
  @Header('Cache-Control', 'private, no-store')
  async results(
    @Headers('authorization') auth: string | undefined,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const { id: playerId } = await this.profiles.getProfile(auth);
    return this.db.$transaction(async tx => {
      const session = await lockSession(tx, id, 'snapshot');
      if (!session || session.cancelledAt || session.competition !== 'FASTEST_FINISH') throw new NotFoundException();
      const registration = await tx.sessionRegistration.findUnique({
        where: { sessionId_playerId: { sessionId: id, playerId } },
        select: { run: { select: { id: true } }, team: { select: { run: { select: { id: true } } } } },
      });
      if (!registration) throw new NotFoundException();
      const now = new Date();
      const deadline = reviewEndsAt(session);
      const { snapshot } = await tx.experienceVersion.findUniqueOrThrow({
        where: { experienceId_number: { experienceId: session.experienceId, number: session.versionNumber } },
        select: { snapshot: true },
      });
      return {
        title: experienceDraftSchema.parse(snapshot).title, reviewEndsAt: deadline,
        viewerRunId: registration.run?.id ?? registration.team?.run?.id ?? null,
        standings: now < deadline ? null : standingsFor(session, now, await sessionRoster(tx, session)),
      };
    });
  }

  @Post(':id/registrations')
  @Header('Cache-Control', 'private, no-store')
  async register(
    @Headers('authorization') auth: string | undefined,
    @Param('id', ParseUUIDPipe) sessionId: string,
    @Body() body: unknown,
  ) {
    const { id: playerId } = await this.profiles.getProfile(auth);
    const parsed = registerSessionSchema.safeParse(body ?? {});
    if (!parsed.success) throw new BadRequestException('Provide a valid invitation code.');
    return this.db.$transaction(async (tx) => {
      // All registrations for this session acquire the same lock before counting seats.
      const session = await lockSession(tx, sessionId, 'write');
      if (!session) throw new NotFoundException();
      const existing = await tx.sessionRegistration.findUnique({
        where: { sessionId_playerId: { sessionId, playerId } },
      });
      if (existing) return existing;
      const { inviteCode } = parsed.data;
      if (session.unlistedAt || session.cancelledAt) throw new NotFoundException();
      if (session.visibility === 'PRIVATE' &&
          (!inviteCode || !session.inviteDigest ||
            !timingSafeEqual(Buffer.from(inviteDigest(inviteCode), 'hex'), Buffer.from(session.inviteDigest, 'hex')))) {
        throw new NotFoundException();
      }
      const occupied = await tx.sessionRegistration.count({ where: { sessionId } });
      if (occupied >= session.capacity) throw new ConflictException('This session is full.');
      requireRegistrationOpen(session, new Date());
      return tx.sessionRegistration.create({ data: { sessionId, playerId } });
    });
  }

  @Post(':id/invitations')
  @Header('Cache-Control', 'private, no-store')
  async replaceInvitation(
    @Headers('authorization') auth: string | undefined,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const { id: hostId } = await this.profiles.getProfile(auth);
    return this.db.$transaction(async tx => {
      const session = await lockSession(tx, id, 'write');
      if (!session || session.hostId !== hostId || session.visibility !== 'PRIVATE' || session.unlistedAt) {
        throw new NotFoundException();
      }
      requireRegistrationOpen(session, new Date());
      const inviteCode = randomBytes(32).toString('hex');
      await tx.gameSession.update({ where: { id }, data: { inviteDigest: inviteDigest(inviteCode) } });
      return { id, inviteCode };
    });
  }
}
