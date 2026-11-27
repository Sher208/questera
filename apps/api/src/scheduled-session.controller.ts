import type { IncomingMessage } from 'node:http';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException, Body, ConflictException, Controller, Get, Header, Headers,
  NotFoundException, Param, ParseUUIDPipe, Post, Query, Req, Sse, StreamableFile,
} from '@nestjs/common';
import { experienceDraftSchema, linearChallengeTotal, registerSessionSchema, scheduleSessionSchema } from '@questera/contracts';
import { activeChallenge } from './challenge-progression.js';
import { DatabaseService } from './database.service.js';
import type { GameSession } from './generated/prisma/client.js';
import { PhotoStorageService } from './photo-storage.service.js';
import { snapshotEvents } from './snapshot-events.js';
import { ProfileService } from './profile.service.js';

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
    const session = await this.db.gameSession.create({
      data: {
        ...details,
        hostId,
        versionNumber: experience.publishedVersion,
        startsAt: start,
        endsAt: end,
        inviteDigest: inviteCode ? digest(inviteCode).toString('hex') : null,
      },
    });
    return { id: session.id, inviteCode };
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async discover(
    @Headers('authorization') auth: string | undefined,
    @Query('after', new ParseUUIDPipe({ optional: true })) after?: string,
  ) {
    await this.profiles.getProfile(auth);
    const cursor = after ? await this.db.gameSession.findFirst({
      where: { id: after, visibility: 'PUBLIC' },
      select: { id: true, startsAt: true },
    }) : null;
    if (after && !cursor) throw new NotFoundException();
    const now = new Date();
    const sessions = await this.db.gameSession.findMany({
      where: {
        visibility: 'PUBLIC',
        endsAt: { gt: now },
        ...(cursor && { OR: [
          { startsAt: { gt: cursor.startsAt } },
          { startsAt: cursor.startsAt, id: { gt: cursor.id } },
        ] }),
      },
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      take: 51,
      include: { version: { select: { snapshot: true, experience: { select: { city: { select: { name: true } } } } } }, _count: { select: { registrations: true } } },
    });
    const page = sessions.slice(0, 50);
    return {
      sessions: page.map(({ id, startsAt, endsAt, capacity, allowLateEntry, version, _count }) => {
        const { title, meetingPoint } = experienceDraftSchema.parse(version.snapshot);
        return {
          id, title, city: version.experience.city.name, meetingPoint, startsAt, endsAt,
          registrationOpen: endsAt > now && (allowLateEntry || startsAt > now),
          format: 'SOLO', availableSeats: capacity - _count.registrations,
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
      include: { version: { select: { snapshot: true } } },
    });
    const now = new Date();
    return sessions.map(({ id, startsAt, endsAt, version }) => ({
      id, startsAt, endsAt, status: sessionStatus(startsAt, endsAt, now), title: experienceDraftSchema.parse(version.snapshot).title,
    }));
  }

  @Get(':id/live')
  @Header('Cache-Control', 'private, no-store')
  async live(
    @Headers('authorization') auth: string | undefined,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const { id: hostId } = await this.profiles.getProfile(auth);
    const session = await this.db.gameSession.findFirst({
      where: { id, hostId },
      include: {
        version: { select: { snapshot: true } },
        referencePhotos: { select: { challengeId: true, objectKey: true } },
        registrations: {
          orderBy: [{ registeredAt: 'asc' }, { playerId: 'asc' }],
          include: { player: { select: { displayName: true } }, run: { select: { position: true, activeChallengeId: true } } },
        },
      },
    });
    if (!session) throw new NotFoundException();
    const { title, challenges } = experienceDraftSchema.parse(session.version.snapshot);
    const references = new Map(session.referencePhotos.map(({ challengeId, objectKey }) => [
      challengeId, createHash('sha256').update(objectKey).digest('hex'),
    ]));
    const attempts = await this.db.challengeAttempt.findMany({
      where: { run: { sessionId: id }, OR: [{ status: 'PENDING' }, { reviewedAt: { not: null } }, { photo: { isNot: null } }] },
      orderBy: [{ createdAt: 'asc' }, { runId: 'asc' }, { id: 'asc' }],
      include: { photo: { select: { attemptId: true } }, run: { select: { player: { select: { displayName: true } } } } },
    });
    const activity = attempts.map(({ runId, id, run, challengeId, status, answer, photo, createdAt, reviewedAt, feedback }) => {
      const challenge = challenges.find(item => item.id === challengeId);
      return { runId, id, challengeId, player: run.player.displayName, challenge: challenge?.title,
        criteria: challenge?.criteria, status, answer, hasPhoto: !!photo, createdAt, reviewedAt, feedback };
    });
    return {
      title, total: linearChallengeTotal(challenges),
      roster: session.registrations.map(({ playerId, player, run }) => {
        const challenge = run && activeChallenge(challenges, run);
        return {
          playerId, name: player.displayName, started: !!run, completed: run?.position ?? 0,
          finished: !!run && !challenge, challenge: challenge?.title,
        };
      }),
      photoChallenges: challenges.filter(item => item.type === 'PHOTO' && item.mode === 'MANUAL').map(item => ({
        id: item.id, title: item.title, referenceVersion: references.get(item.id),
      })),
      queue: activity.filter(item => item.status === 'PENDING'),
      activity: activity.sort((a, b) => (b.reviewedAt ?? b.createdAt).getTime() - (a.reviewedAt ?? a.createdAt).getTime()).slice(0, 30).map(({ id, runId, player, challenge, status, createdAt, reviewedAt, feedback }) => ({
        id, runId, player, challenge, status, createdAt, reviewedAt, feedback,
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
      include: { session: { include: { version: { select: { snapshot: true } } } }, run: { select: { id: true, position: true, activeChallengeId: true } } },
    });
    const now = new Date();
    return registrations.map(({ session, run }) => {
      const { title, challenges } = experienceDraftSchema.parse(session.version.snapshot);
      return {
        id: session.id, title, startsAt: session.startsAt, endsAt: session.endsAt,
        status: sessionStatus(session.startsAt, session.endsAt, now),
        completed: !!run && !activeChallenge(challenges, run),
        runId: run?.id ?? null,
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
      const [session] = await tx.$queryRaw<GameSession[]>`
        SELECT * FROM "GameSession" WHERE "id" = ${sessionId}::uuid FOR UPDATE
      `;
      if (!session) throw new NotFoundException();
      const existing = await tx.sessionRegistration.findUnique({
        where: { sessionId_playerId: { sessionId, playerId } },
      });
      if (existing) return existing;
      const { inviteCode } = parsed.data;
      if (session.visibility === 'PRIVATE' &&
          (!inviteCode || !session.inviteDigest || !timingSafeEqual(digest(inviteCode), Buffer.from(session.inviteDigest, 'hex')))) {
        throw new NotFoundException();
      }
      const occupied = await tx.sessionRegistration.count({ where: { sessionId } });
      if (occupied >= session.capacity) throw new ConflictException('This session is full.');
      const now = new Date();
      if (now >= session.endsAt || (!session.allowLateEntry && now >= session.startsAt)) {
        throw new ConflictException('Registration is closed.');
      }
      return tx.sessionRegistration.create({ data: { sessionId, playerId } });
    });
  }
}

function digest(code: string) {
  return createHash('sha256').update(code).digest();
}

function sessionStatus(startsAt: Date, endsAt: Date, now: Date) {
  if (now < startsAt) return 'UPCOMING';
  return now >= endsAt ? 'CLOSED' : 'ACTIVE';
}
