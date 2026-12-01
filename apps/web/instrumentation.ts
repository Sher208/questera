import { apiUrl } from './api-config';

export async function register() {
  const { initialize } = await import('./observability');
  initialize();
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  apiUrl('health');
  if (process.env.APP_ENV !== 'production' && process.env.APP_ENV !== 'staging') return;
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || !process.env.CLERK_SECRET_KEY) {
    throw new Error('Set the web Clerk publishable key at build time and the Clerk secret at runtime.');
  }
}

export const onRequestError: typeof import('@sentry/nextjs').captureRequestError = async (...args) => {
  if (process.env.OBSERVABILITY_PROVIDER === 'sentry') {
    const { captureRequestError } = await import('@sentry/nextjs');
    return captureRequestError(...args);
  }
  const { telemetry } = await import('./observability');
  telemetry.captureException(args[0]);
};
