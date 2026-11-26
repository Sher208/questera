'use server';

import { auth } from '@clerk/nextjs/server';
import { studioMutationSchema, type StudioExperience, type StudioResponse } from '@questera/contracts';

async function studioRequest(body?: string) {
  const session = await auth();
  const token = session.isAuthenticated ? await session.getToken() : null;
  if (!token) return null;
  const baseUrl = process.env.API_BASE_URL ?? 'http://127.0.0.1:3001';
  return fetch(new URL('/api/v1/studio', baseUrl), {
    method: body === undefined ? 'GET' : 'POST',
    body,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  });
}

export async function loadStudio(): Promise<StudioResponse> {
  const response = await studioRequest();
  if (!response?.ok) throw new Error('Unable to load Studio.');
  return response.json();
}

export async function saveStudio(input: unknown): Promise<{ experience?: StudioExperience; errors?: string[] }> {
  const parsed = studioMutationSchema.safeParse(input);
  if (!parsed.success) {
    return { errors: parsed.error.issues.map(({ path, message }) => `${path.slice(1).join('.')}: ${message}`) };
  }
  try {
    const response = await studioRequest(JSON.stringify(parsed.data));
    if (!response || response.status === 401) return { errors: ['Sign in again to save this draft.'] };
    if (response.ok) return { experience: await response.json() };
    if (response.status === 400 || response.status === 409) {
      const { message } = await response.json();
      return { errors: Array.isArray(message) ? message : [message] };
    }
  } catch {
    return { errors: ['Studio could not reach the API. Try again.'] };
  }
  return { errors: ['Studio could not save your draft. Try again.'] };
}
