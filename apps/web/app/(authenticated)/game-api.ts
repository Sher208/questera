import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { clerkConfigured } from '../../auth-config';

export async function gameRequest(path: string, body?: object) {
  if (!clerkConfigured) redirect('/sign-in');
  const session = await auth();
  const token = session.isAuthenticated ? await session.getToken() : null;
  if (!token) return session.redirectToSignIn();
  return fetch(new URL(`/api/v1/${path}`, process.env.API_BASE_URL ?? 'http://127.0.0.1:3001'), {
    method: body === undefined ? 'GET' : 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  });
}
