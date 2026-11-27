import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { test } from 'node:test';
import { loadConfig } from '../dist/config.js';
import { SessionService } from '../dist/session.service.js';

const env = {
  DATABASE_URL: 'postgresql://localhost/questera',
  AUTH_PROVIDER: 'disabled',
};
test('development config validates database, pool, origin and disabled boundaries', () => {
  const config = loadConfig(env);
  assert.match(config.database.connectionString, /sslmode=disable/);
  assert.equal(config.database.max, 5);
  assert.equal(config.storage, undefined);
  assert.throws(() => loadConfig({ ...env, DATABASE_POOL_MIN: '6' }), /DATABASE_POOL_MIN/);
  assert.throws(() => loadConfig({ ...env, CORS_ALLOWED_ORIGINS: 'https://app.example.test/path' }), /CORS_ALLOWED_ORIGINS/);
  assert.throws(() => loadConfig({ ...env, APP_ENV: 'production', DATABASE_SSL_MODE: 'disable' }), /DATABASE_SSL_MODE/);
  assert.throws(() => loadConfig({ ...env, STORAGE_PROVIDER: 's3', S3_ENDPOINT: 'http://storage:9000' }), /S3_ACCESS_KEY_ID/);
});

test('Clerk verifies locally signed session tokens and rejects invalid claims or signatures', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const issuer = 'https://clerk.example.test';
  const origin = 'https://app.example.test';
  const auth = new SessionService({ values: loadConfig({
    ...env,
    AUTH_PROVIDER: 'clerk',
    AUTH_ISSUER: issuer,
    AUTH_AUDIENCE: 'questera',
    CLERK_AUTHORIZED_PARTIES: origin,
    CLERK_JWT_KEY: publicKey.export({ type: 'spki', format: 'pem' }),
    CLERK_SECRET_KEY: 'sk_test_local_fixture',
    CLERK_PUBLISHABLE_KEY: 'pk_test_' + Buffer.from('clerk.example.test$').toString('base64'),
  }) });
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const token = (changes = {}) => {
    const header = encode({ alg: 'RS256', typ: 'JWT', kid: 'test', cat: 'cl_B7d4PD111AAA' });
    const payload = encode({ sub: 'user_fixture', sid: 'sess_fixture', iss: issuer, aud: 'questera',
      azp: origin, iat: now, nbf: now - 1, exp: now + 60, ...changes });
    const data = `${header}.${payload}`;
    return `Bearer ${data}.${sign('RSA-SHA256', Buffer.from(data), privateKey).toString('base64url')}`;
  };
  assert.deepEqual(await auth.authenticate(token()), { issuer, subject: 'user_fixture' });
  for (const changes of [{ iss: 'https://other.example.test' }, { azp: undefined }, { aud: 'other' }, { exp: now - 60 }]) {
    await assert.rejects(auth.authenticate(token(changes)), { status: 401 });
  }
  await assert.rejects(auth.authenticate(token().replace(/\.[^.]+$/, '.AA')), { status: 401 });
});

test('Clerk webhook adapter checks the original body signature', async () => {
  const { createHmac } = await import('node:crypto');
  const issuer = 'https://clerk.example.test';
  const webhookKey = Buffer.from('questera webhook fixture signing key');
  const auth = new SessionService({ values: loadConfig({
    ...env, AUTH_PROVIDER: 'clerk', AUTH_ISSUER: issuer,
    CLERK_AUTHORIZED_PARTIES: 'https://app.example.test',
    CLERK_SECRET_KEY: 'sk_test_local_fixture',
    CLERK_PUBLISHABLE_KEY: 'pk_test_' + Buffer.from('clerk.example.test$').toString('base64'),
    CLERK_WEBHOOK_SIGNING_SECRET: 'whsec_' + webhookKey.toString('base64'),
  }) });
  const body = JSON.stringify({ type: 'user.deleted', data: { id: 'user_fixture' } });
  const id = 'msg_fixture';
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac('sha256', webhookKey).update(`${id}.${timestamp}.${body}`).digest('base64');
  const request = body => new Request('https://api.example.test/webhooks/clerk', {
    method: 'POST', body, headers: {
      'svix-id': id, 'svix-timestamp': timestamp, 'svix-signature': `v1,${signature}`,
    },
  });
  assert.deepEqual(await auth.deletedIdentity(request(body)), { issuer, subject: 'user_fixture' });
  await assert.rejects(auth.deletedIdentity(request(body + ' ')), { status: 400 });
});
