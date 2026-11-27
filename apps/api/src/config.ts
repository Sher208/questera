import { createPublicKey } from 'node:crypto';

export function loadConfig(env: NodeJS.ProcessEnv = process.env) {
  const read = (name: string) => env[name]?.trim() || undefined;
  const fail = (name: string, reason: string): never => { throw new Error(`${name}: ${reason}`); };
  const required = (name: string) => read(name) ?? fail(name, 'set this variable');
  const choice = <T extends string>(name: string, fallback: string, options: readonly T[]) => {
    const value = read(name) ?? fallback;
    return options.find(option => option === value) ?? fail(name, `expected ${options.join(', ')}`);
  };
  const integer = (name: string, fallback: number, min: number, max: number) => {
    const value = Number(read(name) ?? fallback);
    return Number.isInteger(value) && value >= min && value <= max ? value : fail(name, `expected integer ${min}–${max}`);
  };
  const url = (name: string, value: string, protocols: string[]) => {
    let parsed: URL;
    try { parsed = new URL(value); } catch { return fail(name, 'expected an absolute URL'); }
    if (!protocols.includes(parsed.protocol) || !parsed.hostname) fail(name, 'invalid URL scheme or host');
    return parsed;
  };
  const origins = (name: string, values = '') => values.split(',').map(value => value.trim()).filter(Boolean).map(value => {
    const parsed = url(name, value, ['http:', 'https:']);
    return parsed.origin === value ? value : fail(name, 'use exact origins without paths or trailing slashes');
  });

  const appEnv = choice('APP_ENV', 'development', ['local', 'development', 'staging', 'production']);
  const deployed = appEnv === 'staging' || appEnv === 'production';
  const databaseUrl = url('DATABASE_URL', required('DATABASE_URL'), ['postgres:', 'postgresql:']);
  const sslMode = choice('DATABASE_SSL_MODE', databaseUrl.searchParams.get('sslmode') ?? (deployed ? 'verify-full' : 'disable'), ['disable', 'verify-full']);
  if (deployed && sslMode !== 'verify-full') fail('DATABASE_SSL_MODE', 'staging and production require verify-full');
  databaseUrl.searchParams.set('sslmode', sslMode);
  const max = integer('DATABASE_POOL_MAX', 5, 1, 100);

  const authProvider = choice('AUTH_PROVIDER', 'clerk', ['clerk', 'disabled']);
  if (deployed && authProvider === 'disabled') fail('AUTH_PROVIDER', 'Clerk is required in staging and production');
  const issuer = authProvider === 'clerk' ? required('AUTH_ISSUER') : undefined;
  if (issuer) {
    const parsed = url('AUTH_ISSUER', issuer, ['https:']);
    if (parsed.origin !== issuer) fail('AUTH_ISSUER', 'use the exact Clerk origin without a trailing slash');
  }
  const authorizedParties = origins('CLERK_AUTHORIZED_PARTIES', issuer ? required('CLERK_AUTHORIZED_PARTIES') : undefined);
  if (issuer && !authorizedParties.length) fail('CLERK_AUTHORIZED_PARTIES', 'set at least one frontend origin');
  if (deployed && authorizedParties.some(origin => !origin.startsWith('https:'))) {
    fail('CLERK_AUTHORIZED_PARTIES', 'staging and production require HTTPS origins');
  }
  const jwtKey = read('CLERK_JWT_KEY')?.replaceAll('\\n', '\n');
  if (jwtKey) {
    try { createPublicKey(jwtKey); } catch { fail('CLERK_JWT_KEY', 'expected a PEM public key'); }
    if (!jwtKey.startsWith('-----BEGIN PUBLIC KEY-----')) fail('CLERK_JWT_KEY', 'expected a PEM public key');
  }
  const legacyIdentityIssuer = read('LEGACY_CLERK_ISSUER');
  if (legacyIdentityIssuer && url('LEGACY_CLERK_ISSUER', legacyIdentityIssuer, ['https:']).origin !== legacyIdentityIssuer) {
    fail('LEGACY_CLERK_ISSUER', 'use the exact original Clerk origin without a trailing slash');
  }
  const auth = issuer ? {
    issuer, authorizedParties, audience: read('AUTH_AUDIENCE'), jwtKey,
    secretKey: required('CLERK_SECRET_KEY'), publishableKey: required('CLERK_PUBLISHABLE_KEY'),
    webhookSecret: read('CLERK_WEBHOOK_SIGNING_SECRET'),
  } : undefined;

  const storageProvider = choice('STORAGE_PROVIDER', deployed ? 's3' : 'disabled', ['s3', 'disabled']);
  if (deployed && storageProvider === 'disabled') fail('STORAGE_PROVIDER', 'configure private S3-compatible storage');
  const endpoint = read('S3_ENDPOINT');
  if (endpoint && storageProvider === 's3') {
    const parsed = url('S3_ENDPOINT', endpoint, deployed ? ['https:'] : ['http:', 'https:']);
    if (parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/') {
      fail('S3_ENDPOINT', 'use the service origin without credentials, path, query or fragment');
    }
  }
  const accessKeyId = read('S3_ACCESS_KEY_ID');
  const secretAccessKey = read('S3_SECRET_ACCESS_KEY');
  if (storageProvider === 's3' && (Boolean(accessKeyId) !== Boolean(secretAccessKey) || (endpoint && !accessKeyId))) {
    fail('S3_ACCESS_KEY_ID / S3_SECRET_ACCESS_KEY', 'set both credentials for a custom endpoint');
  }

  return {
    appEnv,
    host: read('APP_HOST') ?? '0.0.0.0',
    port: integer('APP_PORT', 3001, 1, 65535),
    logLevel: choice('LOG_LEVEL', 'info', ['debug', 'info', 'warn', 'error']),
    corsOrigins: origins('CORS_ALLOWED_ORIGINS', read('CORS_ALLOWED_ORIGINS')),
    database: {
      connectionString: databaseUrl.toString(),
      min: integer('DATABASE_POOL_MIN', 0, 0, max),
      max,
      connectionTimeoutMillis: 3000,
      idleTimeoutMillis: 30000,
      query_timeout: 12000,
      statement_timeout: 10000,
    },
    auth,
    legacyIdentityIssuer,
    storage: storageProvider === 's3' ? {
      endpoint, region: required('S3_REGION'), bucket: required('S3_BUCKET'),
      forcePathStyle: choice('S3_FORCE_PATH_STYLE', 'false', ['true', 'false']) === 'true',
      credentials: accessKeyId && secretAccessKey ? { accessKeyId, secretAccessKey } : undefined,
    } : undefined,
  };
}

export class RuntimeConfig {
  readonly values = loadConfig();
}
