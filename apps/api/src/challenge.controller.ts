import type { IncomingMessage } from 'node:http';
import { randomUUID } from 'node:crypto';
import {
  BadRequestException, Body, ConflictException, Controller, Get, Header, Headers,
  HttpException, HttpStatus, InternalServerErrorException, NotFoundException, Param, ParseUUIDPipe, Post, Req, Sse, StreamableFile,
} from '@nestjs/common';
import {
  experienceDraftSchema, linearChallengeTotal, locationSubmissionSchema, nextChallengeId, playerChallenge,
  type Challenge, type ExperienceDraft, type LocationSubmission,
} from '@questera/contracts';
import { activeChallenge } from './challenge-progression.js';
import { DatabaseService } from './database.service.js';
import type { ChallengeRun, LocationResult, Prisma } from './generated/prisma/client.js';
import { snapshotEvents } from './snapshot-events.js';
import { PhotoStorageService } from './photo-storage.service.js';
import { ProfileService } from './profile.service.js';

const locationIntervalMs = 5_000;
const locationMaxAgeMs = 30_000;
const locationFutureToleranceMs = 5_000;

@Controller({ path: 'challenge-runs', version: '1' })
export class ChallengeController {
  constructor(private readonly db: DatabaseService, private readonly profiles: ProfileService, private readonly photos: PhotoStorageService) {}

  @Post()
  @Header('Cache-Control', 'private, no-store')
  async start(@Headers('authorization') auth: string | undefined, @Body() body: unknown) {
    const { id: playerId } = await this.profiles.getProfile(auth);
    const experienceId = requiredUuid(field(body, 'experienceId'));
    const experience = await this.db.experience.findFirst({
      where: { id: experienceId, ownerId: playerId, publishedVersion: { gt: 0 } },
      select: { publishedVersion: true },
    });
    if (!experience) throw new NotFoundException();
    const [run] = await this.db.$queryRaw<{ id: string }[]>`
      INSERT INTO "ChallengeRun" ("id", "experienceId", "versionNumber", "playerId")
      VALUES (${randomUUID()}::uuid, ${experienceId}::uuid, ${experience.publishedVersion}, ${playerId}::uuid)
      ON CONFLICT ("experienceId", "versionNumber", "playerId") WHERE "sessionId" IS NULL
      DO UPDATE SET "playerId" = EXCLUDED."playerId"
      RETURNING "id"
    `;
    return run;
  }

  @Post('sessions/:sessionId')
  @Header('Cache-Control', 'private, no-store')
  async startSession(
    @Headers('authorization') auth: string | undefined,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ) {
    const { id: playerId } = await this.profiles.getProfile(auth);
    const registration = await this.db.sessionRegistration.findUnique({
      where: { sessionId_playerId: { sessionId, playerId } },
      include: { session: true, run: { select: { id: true } } },
    });
    if (!registration) throw new NotFoundException();
    if (registration.run) return registration.run;
    requireActiveSession(registration.session);
    const { experienceId, versionNumber } = registration.session;
    return this.db.challengeRun.upsert({
      where: { sessionId_playerId: { sessionId, playerId } },
      create: { sessionId, playerId, experienceId, versionNumber },
      update: { playerId },
      select: { id: true },
    });
  }

  @Get(':runId')
  @Header('Cache-Control', 'private, no-store')
  async progress(
    @Headers('authorization') auth: string | undefined,
    @Param('runId', ParseUUIDPipe) runId: string,
  ) {
    return this.withRun(auth, runId, async (tx, run, draft, session) => {
      const challenge = activeChallenge(draft.challenges, run);
      const progress = { title: draft.title, position: run.position, total: linearChallengeTotal(draft.challenges) };
      if (!challenge) return { ...progress, completed: true, challenge: null };
      const pending = await tx.challengeAttempt.findFirst({
        where: { runId, challengeId: challenge.id, status: 'PENDING' },
        select: { id: true },
      });
      const rejected = await tx.challengeAttempt.findFirst({
        where: { runId, challengeId: challenge.id, status: 'REJECTED', reviewedAt: { not: null } },
        orderBy: [{ reviewedAt: 'desc' }, { id: 'desc' }],
        select: { id: true, feedback: true },
      });
      return {
        completed: false,
        rejectionFeedback: pending ? null : rejected?.feedback ?? null,
        rejectedAttemptId: rejected?.id ?? null,
        ...progress,
        closed: session !== null && session.endsAt.getTime() <= Date.now(),
        challenge: playerChallenge(challenge),
        pendingAttemptId: pending?.id ?? null,
      };
    });
  }

  @Sse(':runId/events')
  @Header('Cache-Control', 'private, no-store')
  async events(
    @Headers('authorization') auth: string | undefined,
    @Param('runId', ParseUUIDPipe) runId: string,
  ) {
    return snapshotEvents(() => this.progress(auth, runId), await this.progress(auth, runId));
  }

  @Post(':runId/photos/:challengeId/:attemptId')
  @Header('Cache-Control', 'private, no-store')
  async submitPhoto(
    @Headers('authorization') auth: string | undefined,
    @Param('runId', ParseUUIDPipe) runId: string,
    @Param('challengeId', ParseUUIDPipe) challengeId: string,
    @Param('attemptId', ParseUUIDPipe) id: string,
    @Req() request: IncomingMessage,
  ) {
    await this.withRun(auth, runId, async (tx, run, draft, session) => {
      const previous = await tx.challengeAttempt.findUnique({ where: { runId_id: { runId, id } } });
      if (!previous) requirePhotoChallenge(draft, run, challengeId, session);
    });
    const { bytes, digest } = await this.photos.decode(request);
    return this.withRun(auth, runId, async (tx, run, draft, session) => {
      const previous = await tx.challengeAttempt.findUnique({
        where: { runId_id: { runId, id } }, include: { photo: true },
      });
      if (previous) {
        if (previous.challengeId !== challengeId || previous.photo?.digest !== digest) {
          throw new ConflictException('This attempt ID was used for another submission.');
        }
        return { id, status: previous.status };
      }
      const challenge = requirePhotoChallenge(draft, run, challengeId, session);
      const pending = await tx.challengeAttempt.findFirst({ where: { runId, challengeId, status: 'PENDING' } });
      if (pending) throw new ConflictException('A submission is awaiting review.');
      const objectKey = await this.photos.save(bytes);
      if (session) requireActiveSession(session);
      const status = challenge.mode === 'MANUAL' ? 'PENDING' : 'APPROVED';
      await tx.challengeAttempt.create({
        data: { runId, id, challengeId, status, photo: { create: { objectKey, digest, byteSize: bytes.length } } },
      });
      if (status === 'APPROVED') await advance(tx, runId, draft, challenge);
      return { id, status };
    });
  }

  @Get(':runId/attempts/:attemptId/photo')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async photo(
    @Headers('authorization') auth: string | undefined,
    @Param('runId', ParseUUIDPipe) runId: string,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
  ) {
    const key = await this.withRun(auth, runId, async (tx) => {
      const photo = await tx.photoEvidence.findUnique({ where: { runId_attemptId: { runId, attemptId } } });
      if (!photo) throw new NotFoundException();
      return photo.objectKey;
    }, true);
    return new StreamableFile(await this.photos.read(key), { type: 'image/jpeg' });
  }

  @Post(':runId/attempts')
  @Header('Cache-Control', 'private, no-store')
  async submit(
    @Headers('authorization') auth: string | undefined,
    @Param('runId', ParseUUIDPipe) runId: string,
    @Body() body: unknown,
  ) {
    const id = requiredUuid(field(body, 'id'));
    const challengeId = requiredUuid(field(body, 'challengeId'));
    const answer = field(body, 'answer');
    return this.withRun(auth, runId, async (tx, run, draft, session) => {
      const previous = await tx.challengeAttempt.findUnique({ where: { runId_id: { runId, id } } });
      if (previous) {
        const type = draft.challenges.find(({ id }) => id === previous.challengeId)?.type;
        if (type === 'GPS' || type === 'PHOTO' || previous.challengeId !== challengeId || previous.answer !== (answer ?? null)) {
          throw new ConflictException('This attempt ID was used for another submission.');
        }
        return { id, status: previous.status };
      }

      if (session) requireActiveSession(session);
      const challenge = activeChallenge(draft.challenges, run);
      if (challenge?.id !== challengeId) throw new ConflictException('This challenge is not active.');
      const pending = await tx.challengeAttempt.findFirst({
        where: { runId, challengeId, status: 'PENDING' },
      });
      if (pending) throw new ConflictException('A submission is awaiting review.');
      const status = verify(challenge, answer);
      const submittedAnswer = typeof answer === 'string' ? answer : undefined;
      await tx.challengeAttempt.create({ data: { runId, id, challengeId, answer: submittedAnswer ?? null, status } });
      if (status === 'APPROVED') await advance(tx, runId, draft, challenge, submittedAnswer);
      return { id, status };
    });
  }

  @Post(':runId/location')
  @Header('Cache-Control', 'private, no-store')
  async submitLocation(
    @Headers('authorization') auth: string | undefined,
    @Param('runId', ParseUUIDPipe) runId: string,
    @Body() body: unknown,
  ) {
    const parsed = locationSubmissionSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Provide a valid location reading.');
    const { location } = parsed.data;
    const id = parsed.data.id.toLowerCase();
    const challengeId = parsed.data.challengeId.toLowerCase();

    return this.withRun(auth, runId, async (tx, run, draft, session) => {
      const previous = await tx.challengeAttempt.findUnique({ where: { runId_id: { runId, id } } });
      if (previous) {
        if (previous.challengeId !== challengeId || !previous.locationResult) {
          throw new ConflictException('This attempt ID was used for another submission.');
        }
        return { id, status: previous.status, result: previous.locationResult };
      }

      if (session) requireActiveSession(session);
      const challenge = activeChallenge(draft.challenges, run);
      if (challenge?.id !== challengeId || challenge.type !== 'GPS') {
        throw new ConflictException('This GPS challenge is not active.');
      }

      const now = Date.now();
      const recent = await tx.challengeAttempt.findFirst({
        where: { runId, locationResult: { not: null }, createdAt: { gt: new Date(now - locationIntervalMs) } },
        select: { id: true },
      });
      if (recent) throw new HttpException('Wait a few seconds before checking your location again.', HttpStatus.TOO_MANY_REQUESTS);
      const result = await verifyLocation(tx, challenge.checkpoint, location, now);
      if (session) requireActiveSession(session);
      const status = result === 'VERIFIED' ? 'APPROVED' : 'REJECTED';
      await tx.challengeAttempt.create({
        data: { runId, id, challengeId, status, locationResult: result, createdAt: new Date(now) },
      });
      if (status === 'APPROVED') await advance(tx, runId, draft, challenge);
      return { id, status, result };
    });
  }

  @Post(':runId/attempts/:attemptId/review')
  @Header('Cache-Control', 'private, no-store')
  async review(
    @Headers('authorization') auth: string | undefined,
    @Param('runId', ParseUUIDPipe) runId: string,
    @Param('attemptId', ParseUUIDPipe) attemptId: string,
    @Body() body: unknown,
  ) {
    const approved = field(body, 'approved');
    if (typeof approved !== 'boolean') throw new BadRequestException('Specify whether to approve.');
    const input = field(body, 'feedback');
    const feedback = typeof input === 'string' ? input.trim() : '';
    if (!approved && (!feedback || feedback.length > 1000)) {
      throw new BadRequestException('Enter rejection feedback of up to 1000 characters.');
    }
    const status = approved ? 'APPROVED' : 'REJECTED';
    return this.withRun(auth, runId, async (tx, run, draft) => {
      const where = { runId_id: { runId, id: attemptId } };
      const attempt = await tx.challengeAttempt.findUnique({ where });
      if (!attempt) throw new NotFoundException();
      const challenge = draft.challenges.find(({ id }) => id === attempt.challengeId);
      if (challenge?.mode !== 'MANUAL') throw new ConflictException('This challenge does not use manual review.');
      if (attempt.status === status) return { id: attemptId, status };
      if (attempt.status !== 'PENDING' || activeChallenge(draft.challenges, run)?.id !== attempt.challengeId) {
        throw new ConflictException('This attempt is no longer awaiting review.');
      }
      await tx.challengeAttempt.update({ where, data: { status, reviewedAt: new Date(), feedback: approved ? null : feedback } });
      if (approved) await advance(tx, runId, draft, challenge);
      return { id: attemptId, status };
    }, true);
  }

  private async withRun<T>(
    auth: string | undefined,
    runId: string,
    work: (tx: Prisma.TransactionClient, run: ChallengeRun, draft: ExperienceDraft, session: { startsAt: Date; endsAt: Date } | null) => Promise<T>,
    review = false,
  ) {
    const { id: playerId } = await this.profiles.getProfile(auth);
    return this.db.$transaction(async (tx) => {
      // Serialize submissions and review decisions for this run.
      const [run] = await tx.$queryRaw<ChallengeRun[]>`
        SELECT * FROM "ChallengeRun"
        WHERE "id" = ${runId}::uuid AND (
          (${!review} AND "playerId" = ${playerId}::uuid)
          OR (${review} AND "sessionId" IS NULL AND "playerId" = ${playerId}::uuid)
          OR (${review} AND EXISTS (
            SELECT 1 FROM "GameSession" WHERE "id" = "ChallengeRun"."sessionId" AND "hostId" = ${playerId}::uuid
          ))
        )
        FOR UPDATE
      `;
      if (!run) throw new NotFoundException();
      const version = await tx.experienceVersion.findUniqueOrThrow({
        where: { experienceId_number: { experienceId: run.experienceId, number: run.versionNumber } },
      });
      const session = run.sessionId ? await tx.gameSession.findUniqueOrThrow({
        where: { id: run.sessionId }, select: { startsAt: true, endsAt: true },
      }) : null;
      return work(tx, run, experienceDraftSchema.parse(version.snapshot), session);
    });
  }
}

function requirePhotoChallenge(draft: ExperienceDraft, run: ChallengeRun, challengeId: string, session: { startsAt: Date; endsAt: Date } | null) {
  if (session) requireActiveSession(session);
  const challenge = activeChallenge(draft.challenges, run);
  if (challenge?.id !== challengeId || challenge.type !== 'PHOTO') {
    throw new ConflictException('This photo challenge is not active.');
  }
  return challenge;
}

function requireActiveSession(session: { startsAt: Date; endsAt: Date }) {
  const now = new Date();
  if (now < session.startsAt) throw new ConflictException('This session has not started.');
  if (now >= session.endsAt) throw new ConflictException('This session has closed.');
}

function advance(tx: Prisma.TransactionClient, id: string, draft: ExperienceDraft, challenge: Challenge, answer?: string) {
  const next = nextChallengeId(draft.challenges, challenge, answer);
  return tx.challengeRun.update({ where: { id }, data: { position: { increment: 1 }, activeChallengeId: next ?? null } });
}

function verify(challenge: Challenge, answer: unknown) {
  if (challenge.type === 'PHOTO') throw new BadRequestException('Submit photo evidence through the photo endpoint.');
  if (challenge.type === 'GPS') throw new BadRequestException('Submit a location reading through the location endpoint.');
  if (challenge.type === 'STORY') {
    if (answer !== undefined) throw new BadRequestException('A story acknowledgement takes no answer.');
    return 'APPROVED';
  }
  if (challenge.type === 'ROUTE_CHOICE') {
    if (!challenge.routes?.some(({ label, nextChallengeId }) => label === answer && nextChallengeId)) {
      throw new BadRequestException('Select one of the routes.');
    }
    return 'APPROVED';
  }
  if (typeof answer !== 'string' || !answer.trim() || answer.length > 500) {
    throw new BadRequestException('Provide a nonempty answer of up to 500 characters.');
  }
  if (challenge.type === 'NUMERIC' && !Number.isFinite(Number(answer))) {
    throw new BadRequestException('Provide a finite number.');
  }
  if (challenge.type === 'MULTIPLE_CHOICE' && !challenge.options.includes(answer)) {
    throw new BadRequestException('Select one of the choices.');
  }
  if (challenge.mode === 'MANUAL') return 'PENDING';
  if (challenge.mode === 'ON_SUBMISSION') return 'APPROVED';
  const correct = challenge.type === 'NUMERIC'
    ? Math.abs(Number(answer) - Number(challenge.answer)) <= challenge.tolerance
    : challenge.type === 'TEXT'
      ? answer.trim().toLowerCase() === challenge.answer.toLowerCase()
      : answer === challenge.answer;
  return correct ? 'APPROVED' : 'REJECTED';
}

async function verifyLocation(
  tx: Prisma.TransactionClient,
  checkpoint: Challenge['checkpoint'],
  location: LocationSubmission['location'],
  now: number,
): Promise<LocationResult> {
  const { latitude, longitude, radiusMeters, maxAccuracyMeters } = checkpoint ?? {};
  if (latitude === undefined || longitude === undefined || radiusMeters === undefined || maxAccuracyMeters === undefined) {
    throw new InternalServerErrorException('The checkpoint configuration is incomplete.');
  }
  if (location.capturedAt < now - locationMaxAgeMs || location.capturedAt > now + locationFutureToleranceMs) return 'STALE';
  if (location.accuracyMeters > maxAccuracyMeters) return 'LOW_ACCURACY';

  const [match] = await tx.$queryRaw<{ within: boolean }[]>`
    SELECT ST_DWithin(
      ST_SetSRID(ST_MakePoint(${longitude}::float8, ${latitude}::float8), 4326)::geography,
      ST_SetSRID(ST_MakePoint(${location.longitude}::float8, ${location.latitude}::float8), 4326)::geography,
      ${radiusMeters}::float8
    ) AS "within"
  `;
  return match.within ? 'VERIFIED' : 'OUTSIDE_RADIUS';
}

function field(body: unknown, key: string): unknown {
  return body && typeof body === 'object' && key in body ? (body as Record<string, unknown>)[key] : undefined;
}

function requiredUuid(value: unknown) {
  if (typeof value !== 'string' || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value)) {
    throw new BadRequestException('Provide a valid UUID.');
  }
  return value.toLowerCase();
}
