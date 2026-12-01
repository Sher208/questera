import { traceHeaders } from '../../observability';
import { headers as requestHeaders } from 'next/headers';
import { apiUrl } from '../../api-config';
import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { clerkConfigured } from '../../auth-config';

export async function gameRequest(path: string, body?: object) {
  if (!clerkConfigured) redirect('/sign-in');
  const session = await auth();
  const token = session.isAuthenticated ? await session.getToken() : null;
  if (!token) return session.redirectToSignIn();
  return fetch(apiUrl(path), {
    method: body === undefined ? 'GET' : 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { ...traceHeaders(), 'X-Request-ID': (await requestHeaders()).get('x-request-id') ?? crypto.randomUUID(), Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  });
}
