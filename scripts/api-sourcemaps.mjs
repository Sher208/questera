import { spawnSync } from 'node:child_process';
import { readdirSync, rmSync, readFileSync } from 'node:fs';
const directory = 'apps/api/dist';
const run = args => {
  const result = spawnSync('pnpm', ['exec', 'sentry-cli', ...args], { stdio: 'inherit', env: process.env });
  if (result.status !== 0) throw new Error('Sentry source-map operation failed');
};
const tokenPath = '/run/secrets/sentry_auth_token';
try { process.env.SENTRY_AUTH_TOKEN ||= readFileSync(tokenPath, 'utf8').trim(); } catch { /* Local builds do not mount secrets. */ }
if (process.env.SENTRY_AUTH_TOKEN) {
  if (!process.env.SENTRY_ORG || !process.env.SENTRY_PROJECT) throw new Error('Set SENTRY_ORG and SENTRY_PROJECT for uploads');
  run(['sourcemaps', 'inject', directory]);
  run(['sourcemaps', 'upload', directory]);
} else {
  console.info('API source-map upload skipped: SENTRY_AUTH_TOKEN is not configured');
}
for (const entry of readdirSync(directory, { recursive: true })) {
  if (String(entry).endsWith('.map')) rmSync(`${directory}/${entry}`);
}
