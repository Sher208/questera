import type { IncomingMessage } from 'node:http';
import { randomUUID } from 'node:crypto';
import {
  BadRequestException, Body, ConflictException, Controller, Get, Header, Headers,
  HttpException, HttpStatus, InternalServerErrorException, NotFoundException, Param, ParseUUIDPipe, Post, Query, Req, Sse, StreamableFile,
} from '@nestjs/common';
import {
  experienceDraftSchema, locationSubmissionSchema, revealedRoute, type Challenge, type ExperienceDraft, type LocationSubmission, type RunProgress,
} from '@questera/contracts';
import { DatabaseService } from './database.service.js';
import type { ChallengeRun, GameSession, LocationResult, Prisma } from './generated/prisma/client.js';
import { snapshotEvents } from './snapshot-events.js';
import { PhotoStorageService } from './photo-storage.service.js';
import { ProfileService } from './profile.service.js';
import { lockSession, requireActiveSession, reviewEndsAt } from './session-policy.js';
import { challengeRetryPolicy, requireRetryAllowed } from './challenge-retry-policy.js';
import { advance, requireAvailable, runProgression } from './challenge-progression.js';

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
    return this.db.$transaction(async tx => {
      const session = await lockSession(tx, sessionId, 'write');
      if (!session) throw new NotFoundException();
      const registration = await tx.sessionRegistration.findUnique({
        where: { sessionId_playerId: { sessionId, playerId } },
        include: { run: { select: { id: true } }, team: { include: { run: { select: { id: true } } } } },
      });
      if (!registration) throw new NotFoundException();
      const existingRun = registration.run ?? registration.team?.run;
      if (existingRun) return existingRun;
      requireActiveSession(session);
      const { experienceId, versionNumber } = session;
      if (session.format === 'TEAM' && !registration.teamId) {
        throw new ConflictException('Create or join a team before starting this hunt.');
      }
      return tx.challengeRun.create({
        data: {
          sessionId, experienceId, versionNumber,
          ...(session.format === 'TEAM' ? { teamId: registration.teamId } : { playerId }),
        },
        select: { id: true },
      });
    });
  }

  @Get(':runId')
  @Header('Cache-Control', 'private, no-store')
  async progress(
    @Headers('authorization') auth: string | undefined,
    @Param('runId', ParseUUIDPipe) runId: string,
    @Query('challengeId', new ParseUUIDPipe({ optional: true })) selectedId?: string,
  ): Promise<RunProgress> {
    return this.withRun<RunProgress>(auth, runId, async (tx, run, draft, session, playerId) => {
      const state = await runProgression(tx, run, draft);
      const summary = { title: draft.title, total: draft.challenges.length, sessionId: run.sessionId, format: draft.format };
      if (session?.cancelledAt) return { ...summary, cancelled: true };
      const revealedStops = revealedRoute(draft, state.states, id => state.approvedBy.get(id) === playerId);
      const isMap = draft.format === 'MAP_ADVENTURE';
      const challenges = isMap ? revealedStops.flatMap(stop => stop.challenges) : draft.challenges.flatMap(item => {
        const status = state.states.get(item.id)!;
        // Locked and unchosen routes expose neither their titles nor clues.
        return status === 'LOCKED' || status === 'EXCLUDED' ? [] : [{ id: item.id, title: item.title, optional: item.optional, status }];
      });
      const canFinish = state.canFinish && ![...state.states.values()].includes('PENDING_REVIEW');
      const now = new Date();
      const closed = session !== null && now >= session.endsAt;
      const base = { ...summary, cancelled: false as const, verified: state.completed.size, challenges, canFinish, closed, revealedStops };
      if (run.completedAt) return { ...base, completed: true, challenge: null };
      const selectable = challenges.filter(item => item.status !== 'COMPLETED');
      const link = selectable.find(item => item.id === selectedId) ?? selectable.find(item => !item.optional) ??
        (isMap ? revealedStops.at(-1)?.challenges.find(item => item.status !== 'COMPLETED') : selectable[0]);
      const challenge = link && draft.challenges.find(item => item.id === link.id);
      if (!challenge) return { ...base, completed: false, challenge: null };
      const pending = await tx.challengeAttempt.findFirst({
        where: { runId, challengeId: challenge.id, status: 'PENDING' },
        select: { id: true },
      });
      const rejected = await tx.challengeAttempt.findFirst({
        where: { runId, challengeId: challenge.id, status: 'REJECTED' },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: { id: true, feedback: true, reviewedAt: true },
      });
      const reviewExpired = !!pending && !!session && now >= reviewEndsAt(session);
      const [attempts, reveals] = await Promise.all([
        challengeRetryPolicy(tx, runId, challenge, now),
        tx.challengeHintReveal.findMany({ where: { runId, challengeId: challenge.id }, orderBy: { hintIndex: 'asc' }, select: { hintIndex: true } }),
      ]);
      return {
        ...base,
        completed: false,
        rejectionFeedback: pending ? null : rejected?.feedback ?? null,
        rejectedAttemptId: rejected?.reviewedAt ? rejected.id : null,
        incorrectAnswer: !pending && !!rejected && challenge.mode === 'AUTOMATIC' && challenge.type !== 'GPS',
        challenge: {
          id: challenge.id,
          ...(isMap && { stopId: challenge.stopId }),
          title: challenge.title,
          instructions: challenge.instructions,
          type: challenge.type,
          optional: challenge.optional,
          options: challenge.type === 'MULTIPLE_CHOICE' || challenge.type === 'CHOICE' ? challenge.options : [],
          evidence: challenge.type === 'COMPOSITE' ? challenge.verification.challengeIds.filter(id => !state.excluded.has(id)).map(id => ({
            id, title: state.states.get(id) === 'LOCKED' ? 'Locked evidence challenge' : draft.challenges.find(item => item.id === id)!.title, completed: state.completed.has(id),
          })) : [],
          evidenceMode: challenge.verification.mode,
          evidenceCount: challenge.verification.count,
        },
        pendingAttemptId: reviewExpired ? null : pending?.id ?? null,
        reviewExpired,
        attempts,
        hints: { total: challenge.hints.length, revealed: reveals.map(({ hintIndex }) => challenge.hints[hintIndex]) },
      };
    });
  }

  @Post(':runId/hints')
  @Header('Cache-Control', 'private, no-store')
  async revealHint(
    @Headers('authorization') auth: string | undefined,
    @Param('runId', ParseUUIDPipe) runId: string,
    @Body() body: unknown,
  ) {
    const challengeId = requiredUuid(field(body, 'challengeId'));
    const index = field(body, 'index');
    if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= 5) {
      throw new BadRequestException('Choose a valid hint.');
    }
    return this.withRun(auth, runId, async (tx, run, draft, session, playerId) => {
      const challenge = draft.challenges.find(({ id }) => id === challengeId);
      if (!challenge?.hints[index]) {
        throw new ConflictException('This hint is not available.');
      }
      const where = { runId_challengeId_hintIndex: { runId, challengeId, hintIndex: index } };
      const previous = await tx.challengeHintReveal.findUnique({ where });
      if (previous) return { index, text: challenge.hints[index] };
      const state = await runProgression(tx, run, draft);
      if (run.completedAt || !['AVAILABLE', 'PENDING_REVIEW'].includes(state.states.get(challengeId)!)) throw new ConflictException('This challenge is not active.');
      if (session) requireActiveSession(session);
      const count = await tx.challengeHintReveal.count({ where: { runId, challengeId } });
      if (count !== index) throw new ConflictException('Reveal the previous hint first.');
      const now = new Date();
      if (session) requireActiveSession(session, now);
      await tx.challengeHintReveal.create({ data: { runId, challengeId, hintIndex: index, revealedById: playerId, createdAt: now } });
      return { index, text: challenge.hints[index] };
    });
  }

  @Post(':runId/finish')
  @Header('Cache-Control', 'private, no-store')
  async finish(
    @Headers('authorization') auth: string | undefined,
    @Param('runId', ParseUUIDPipe) runId: string,
  ) {
    return this.withRun(auth, runId, async (tx, run, draft, session) => {
      if (run.completedAt) return { completed: true };
      if (session) requireActiveSession(session);
      const state = await runProgression(tx, run, draft);
      if (!state.canFinish || [...state.states.values()].includes('PENDING_REVIEW')) {
        throw new ConflictException('Complete the required challenges and resolve pending reviews before finishing.');
      }
      const now = new Date();
      if (session) requireActiveSession(session, now);
      await tx.challengeRun.update({ where: { id: runId }, data: { position: state.completed.size, completedAt: now } });
      return { completed: true };
    });
  }

  @Sse(':runId/events')
  @Header('Cache-Control', 'private, no-store')
  async events(
    @Headers('authorization') auth: string | undefined,
    @Param('runId', ParseUUIDPipe) runId: string,
    @Query('challengeId', new ParseUUIDPipe({ optional: true })) selectedId?: string,
  ) {
    return snapshotEvents(() => this.progress(auth, runId, selectedId), await this.progress(auth, runId, selectedId));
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
      if (!previous) {
        const challenge = await requirePhotoChallenge(tx, draft, run, challengeId, session);
        await requireRetryAllowed(tx, runId, challenge);
      }
    });
    const { bytes, digest } = await this.photos.decode(request);
    return this.withRun(auth, runId, async (tx, run, draft, session, playerId) => {
      const previous = await tx.challengeAttempt.findUnique({
        where: { runId_id: { runId, id } }, include: { photo: true },
      });
      if (previous) {
        if (previous.submittedById !== playerId || previous.challengeId !== challengeId || previous.photo?.digest !== digest) {
          throw new ConflictException('This attempt ID was used for another submission.');
        }
        return { id, status: previous.status };
      }
      const challenge = await requirePhotoChallenge(tx, draft, run, challengeId, session);
      await requireRetryAllowed(tx, runId, challenge);
      const objectKey = await this.photos.save(bytes);
      const now = new Date();
      if (session) requireActiveSession(session, now);
      const status = challenge.mode === 'MANUAL' ? 'PENDING' : 'APPROVED';
      await tx.challengeAttempt.create({
        data: { runId, id, challengeId, status, submittedById: playerId, createdAt: now,
          photo: { create: { objectKey, digest, byteSize: bytes.length } } },
      });
      if (status === 'APPROVED') await advance(tx, run, draft, now, playerId);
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
    return this.withRun(auth, runId, async (tx, run, draft, session, playerId) => {
      const previous = await tx.challengeAttempt.findUnique({ where: { runId_id: { runId, id } } });
      if (previous) {
        const type = draft.challenges.find(({ id }) => id === previous.challengeId)?.type;
        if (previous.submittedById !== playerId || type === 'GPS' || type === 'PHOTO' ||
          previous.challengeId !== challengeId || previous.answer !== (answer ?? null)) {
          throw new ConflictException('This attempt ID was used for another submission.');
        }
        return { id, status: previous.status };
      }

      if (session) requireActiveSession(session);
      const { challenge } = await requireAvailable(tx, run, draft, challengeId);
      if (challenge.type === 'COMPOSITE') throw new BadRequestException('Composite evidence is verified automatically.');
      const status = verify(challenge, answer);
      await requireRetryAllowed(tx, runId, challenge);
      const now = new Date();
      if (session) requireActiveSession(session, now);
      await tx.challengeAttempt.create({
        data: { runId, id, challengeId, answer: typeof answer === 'string' ? answer : null,
          status, submittedById: playerId, createdAt: now },
      });
      if (status === 'APPROVED') await advance(tx, run, draft, now, playerId);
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

    return this.withRun(auth, runId, async (tx, run, draft, session, playerId) => {
      const previous = await tx.challengeAttempt.findUnique({ where: { runId_id: { runId, id } } });
      if (previous) {
        if (previous.submittedById !== playerId || previous.challengeId !== challengeId || !previous.locationResult) {
          throw new ConflictException('This attempt ID was used for another submission.');
        }
        return { id, status: previous.status, result: previous.locationResult };
      }

      if (session) requireActiveSession(session);
      const { challenge } = await requireAvailable(tx, run, draft, challengeId);
      if (challenge.type !== 'GPS') {
        throw new ConflictException('This GPS challenge is not active.');
      }

      await requireRetryAllowed(tx, runId, challenge);

      const now = Date.now();
      const recent = await tx.challengeAttempt.findFirst({
        where: { runId, locationResult: { not: null }, createdAt: { gt: new Date(now - locationIntervalMs) } },
        select: { id: true },
      });
      if (recent) throw new HttpException('Wait a few seconds before checking your location again.', HttpStatus.TOO_MANY_REQUESTS);
      const result = await verifyLocation(tx, challenge.checkpoint, location, now);
      const submittedAt = new Date();
      if (session) requireActiveSession(session, submittedAt);
      const status = result === 'VERIFIED' ? 'APPROVED' : 'REJECTED';
      await tx.challengeAttempt.create({
        data: { runId, id, challengeId, status, locationResult: result, submittedById: playerId, createdAt: submittedAt },
      });
      if (status === 'APPROVED') await advance(tx, run, draft, submittedAt, playerId);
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
    return this.withRun(auth, runId, async (tx, run, draft, session) => {
      const where = { runId_id: { runId, id: attemptId } };
      const attempt = await tx.challengeAttempt.findUnique({ where });
      if (!attempt) throw new NotFoundException();
      const challenge = draft.challenges.find(({ id }) => id === attempt.challengeId);
      if (challenge?.mode !== 'MANUAL') throw new ConflictException('This challenge does not use manual review.');
      if (attempt.status === status) return { id: attemptId, status };
      const state = await runProgression(tx, run, draft);
      if (run.completedAt || attempt.status !== 'PENDING' || state.states.get(attempt.challengeId) !== 'PENDING_REVIEW') {
        throw new ConflictException('This attempt is no longer awaiting review.');
      }
      const now = new Date();
      if (session && (session.cancelledAt || now >= reviewEndsAt(session))) {
        throw new ConflictException('This session is closed for review.');
      }
      await tx.challengeAttempt.update({ where, data: { status, reviewedAt: now, feedback: approved ? null : feedback } });
      await advance(tx, run, draft, now, attempt.submittedById, !!session && now >= session.endsAt);
      return { id: attemptId, status };
    }, true);
  }

  private async withRun<T>(
    auth: string | undefined,
    runId: string,
    work: (tx: Prisma.TransactionClient, run: ChallengeRun, draft: ExperienceDraft, session: GameSession | null, playerId: string) => Promise<T>,
    review = false,
  ) {
    const { id: playerId } = await this.profiles.getProfile(auth);
    return this.db.$transaction(async (tx) => {
      const target = await tx.challengeRun.findUnique({ where: { id: runId }, select: { sessionId: true } });
      if (!target) throw new NotFoundException();
      // Lock the session before the run. Moderation and final standings wait for in-flight gameplay.
      const session = target.sessionId ? await lockSession(tx, target.sessionId, 'play') : null;
      const [run] = await tx.$queryRaw<ChallengeRun[]>`
        SELECT * FROM "ChallengeRun"
        WHERE "id" = ${runId}::uuid AND (
          (${!review} AND "playerId" = ${playerId}::uuid)
          OR (${!review} AND EXISTS (
            SELECT 1 FROM "SessionRegistration"
            WHERE "sessionId" = "ChallengeRun"."sessionId" AND "teamId" = "ChallengeRun"."teamId"
              AND "playerId" = ${playerId}::uuid
          ))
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
      return work(tx, run, experienceDraftSchema.parse(version.snapshot), session ?? null, playerId);
    });
  }
}

async function requirePhotoChallenge(tx: Prisma.TransactionClient, draft: ExperienceDraft, run: ChallengeRun, challengeId: string, session: GameSession | null) {
  if (session) requireActiveSession(session);
  const { challenge } = await requireAvailable(tx, run, draft, challengeId);
  if (challenge.type !== 'PHOTO') throw new ConflictException('This photo challenge is not active.');
  return challenge;
}

function verify(challenge: Challenge, answer: unknown) {
  if (challenge.type === 'PHOTO') throw new BadRequestException('Submit photo evidence through the photo endpoint.');
  if (challenge.type === 'GPS') throw new BadRequestException('Submit a location reading through the location endpoint.');
  if (challenge.type === 'STORY') {
    if (answer !== undefined) throw new BadRequestException('A story acknowledgement takes no answer.');
    return 'APPROVED';
  }
  if (typeof answer !== 'string' || !answer.trim() || answer.length > 500) {
    throw new BadRequestException('Provide a nonempty answer of up to 500 characters.');
  }
  if (challenge.type === 'NUMERIC' && !Number.isFinite(Number(answer))) {
    throw new BadRequestException('Provide a finite number.');
  }
  if ((challenge.type === 'MULTIPLE_CHOICE' || challenge.type === 'CHOICE') && !challenge.options.includes(answer)) {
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
