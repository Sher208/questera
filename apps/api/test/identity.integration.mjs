import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { loadConfig } from '../dist/config.js';
import { DatabaseService } from '../dist/database.service.js';
import { ChallengeController } from '../dist/challenge.controller.js';
import { PhotoStorageService } from '../dist/photo-storage.service.js';
import { ProfileService } from '../dist/profile.service.js';

const issuer = 'https://original.example.test';
const legacyIssuer = 'urn:questera:legacy-clerk';

test('legacy ownership survives identity mapping and signed-event retries revoke once', async () => {
  const connectionString = process.env.QUESTERA_INFRA_TEST_DATABASE_URL;
  assert.ok(connectionString, 'Set QUESTERA_INFRA_TEST_DATABASE_URL to a disposable migrated database');
  const config = { values: loadConfig({
    DATABASE_URL: connectionString, AUTH_PROVIDER: 'disabled', LEGACY_CLERK_ISSUER: issuer,
  }) };
  const db = new DatabaseService(config);
  const subject = `test_${randomUUID()}`;
  const unknown = `test_${randomUUID()}`;
  const internalId = randomUUID();
  const newIssuer = 'https://replacement.example.test';
  const profileFor = (issuer, subject) => new ProfileService(db, {
    authenticate: async () => ({ issuer, subject }),
    getDisplayName: async () => 'Same Name',
  }, config);
  try {
    await db.user.create({
      data: { id: internalId, displayName: 'Same Name', role: 'ADMINISTRATOR', legacyClerkUserId: subject,
        identities: { create: { issuer: legacyIssuer, providerSubject: subject } } },
    });
    const unmapped = new ProfileService(db, {
      authenticate: async () => ({ issuer, subject }),
    }, { values: { ...config.values, legacyIdentityIssuer: undefined } });
    await assert.rejects(unmapped.getProfile('fixture'), { status: 503 });
    const migrated = profileFor(issuer, subject);
    const profiles = await Promise.all([migrated.getProfile('fixture'), migrated.getProfile('fixture')]);
    for (const profile of profiles) {
      assert.equal(profile.id, internalId);
      assert.equal(profile.capabilities.moderate, true);
    }
    const separate = profileFor(newIssuer, subject);
    const [separateProfile, concurrent] = await Promise.all([
      separate.getProfile('fixture'), separate.getProfile('fixture'),
    ]);
    assert.equal(separateProfile.id, concurrent.id);
    assert.notEqual(separateProfile.id, internalId);
    assert.equal(separateProfile.capabilities.moderate, false);

    await Promise.all([migrated.revoke({ issuer, subject }), migrated.revoke({ issuer, subject })]);
    await assert.rejects(migrated.getProfile('fixture'), { status: 401 });
    assert.equal(await db.userIdentity.count({ where: { issuer, providerSubject: subject } }), 1);
    assert.equal((await separate.getProfile('fixture')).id, separateProfile.id);

    await migrated.revoke({ issuer, subject: unknown });
    await assert.rejects(profileFor(issuer, unknown).getProfile('fixture'), { status: 401 });
  } finally {
    const identities = await db.userIdentity.findMany({ where: { providerSubject: { in: [subject, unknown] } } });
    await db.userIdentity.deleteMany({ where: { providerSubject: { in: [subject, unknown] } } });
    const ids = identities.map(identity => identity.userId).filter(Boolean);
    await db.user.deleteMany({ where: { id: { in: [...ids, internalId] } } });
    await db.$disconnect();
  }
});

test('private photo endpoints check Questera ownership before storage access', async () => {
  const db = new DatabaseService({ values: loadConfig({
    DATABASE_URL: process.env.QUESTERA_INFRA_TEST_DATABASE_URL, AUTH_PROVIDER: 'disabled',
  }) });
  const ownerId = randomUUID();
  const otherId = randomUUID();
  const experienceId = randomUUID();
  const runId = randomUUID();
  const attemptId = randomUUID();
  const challengeId = randomUUID();
  const objectKey = `test/${attemptId}.jpg`;
  const photoData = Buffer.from('private photo fixture');
  const profiles = { getProfile: async id => ({ id }) };
  const photos = new PhotoStorageService({
    get: async key => {
      assert.equal(key, objectKey);
      return photoData;
    },
  });
  const challenges = new ChallengeController(db, profiles, photos);

  try {
    const city = await db.city.findUniqueOrThrow({ where: { slug: 'bengaluru' } });
    const draft = {
      title: 'Photo fixture', description: '', coverUrl: '', category: '', cityId: city.id,
      neighborhood: '', meetingPoint: '', accessibility: '', safety: '', durationMinutes: 1,
      introduction: '', instructions: '', challenges: [{
        id: challengeId, title: 'Photo', type: 'PHOTO', mode: 'MANUAL', instructions: '',
        criteria: '', answer: '', tolerance: 0, options: [],
      }],
    };
    await db.user.createMany({ data: [{ id: ownerId }, { id: otherId }] });
    await db.experience.create({
      data: { id: experienceId, ownerId, cityId: city.id, draft, publishedVersion: 1,
        versions: { create: { number: 1, snapshot: draft } } },
    });
    await db.challengeRun.create({ data: { id: runId, experienceId, versionNumber: 1, playerId: ownerId } });
    await db.challengeAttempt.create({
      data: { runId, id: attemptId, challengeId, status: 'PENDING', submittedById: ownerId,
        photo: { create: { objectKey, byteSize: photoData.length, digest: 'fixture' } } },
    });

    await assert.rejects(challenges.photo(otherId, runId, attemptId), { status: 404 });
    await assert.rejects(challenges.submitPhoto(otherId, runId, challengeId, attemptId, null), { status: 404 });
    const file = await challenges.photo(ownerId, runId, attemptId);
    const chunks = [];
    for await (const chunk of file.getStream()) chunks.push(chunk);
    assert.deepEqual(Buffer.concat(chunks), photoData);
  } finally {
    await db.photoEvidence.deleteMany({ where: { runId } });
    await db.challengeAttempt.deleteMany({ where: { runId } });
    await db.challengeRun.deleteMany({ where: { id: runId } });
    await db.experienceVersion.deleteMany({ where: { experienceId } });
    await db.experience.deleteMany({ where: { id: experienceId } });
    await db.user.deleteMany({ where: { id: { in: [ownerId, otherId] } } });
    await db.$disconnect();
  }
});
