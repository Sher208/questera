export function apiUrl(path: string) {
  const configured = process.env.API_BASE_URL;
  const base = new URL(configured ?? 'http://127.0.0.1:3001');
  if (!['http:', 'https:'].includes(base.protocol) || !base.hostname || base.origin !== base.href.slice(0, -1)) {
    throw new Error('API_BASE_URL must be an HTTP(S) origin without credentials, path or query.');
  }
  if (process.env.APP_ENV === 'production' || process.env.APP_ENV === 'staging') {
    if (!configured || base.protocol !== 'https:') throw new Error('Set API_BASE_URL to the HTTPS API origin.');
  }
  return new URL(`/api/v1/${path}`, base);
}
