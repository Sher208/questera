import { apiUrl } from './api-config';

export function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  apiUrl('health');
  if (process.env.APP_ENV !== 'production' && process.env.APP_ENV !== 'staging') return;
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || !process.env.CLERK_SECRET_KEY) {
    throw new Error('Set the web Clerk publishable key at build time and the Clerk secret at runtime.');
  }
}
