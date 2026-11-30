import { apiUrl } from '../../../api-config';
import { auth } from '@clerk/nextjs/server';
import { profileResponseSchema } from '@questera/contracts';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { clerkConfigured } from '../../../auth-config';
import { AccountSettings } from './account-settings';
import { InstallApp } from './install-app';

async function loadProfile(token: string) {
  try {
    const response = await fetch(apiUrl('me'), {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`Profile request failed (${response.status}).`);
    return profileResponseSchema.parse(await response.json());
  } catch {
    return null;
  }
}

async function Capabilities({ token }: { token: string }) {
  const profile = await loadProfile(token);
  if (!profile) return <p role="status" className="text-sm text-muted">Questera capabilities are temporarily unavailable.</p>;
  const capabilities = [
    profile.capabilities.play && 'Player',
    profile.capabilities.host && 'Gamemaster',
    profile.capabilities.moderate && 'Administrator',
  ].filter((capability) => capability !== false);

  return (
    <dl className="grid gap-2">
      <dt className="text-sm font-semibold">Questera capabilities</dt>
      <dd><ul className="flex flex-wrap gap-2">
        {capabilities.map((capability) => (
          <li key={capability} className="rounded-full border border-line bg-surface px-3 py-1 text-sm text-muted">
            {capability}
          </li>
        ))}
      </ul></dd>
    </dl>
  );
}

export default async function ProfilePage() {
  if (!clerkConfigured) redirect('/sign-in');
  const session = await auth();
  if (!session.isAuthenticated) return session.redirectToSignIn();
  const token = await session.getToken();
  if (!token) return session.redirectToSignIn();

  return (
    <>
      <header className="page-heading"><h1>Account</h1></header>
      <AccountSettings>
        <Suspense fallback={<p role="status" className="text-sm text-muted">Loading Questera capabilities…</p>}>
          <Capabilities token={token} />
        </Suspense>
      </AccountSettings>
      <InstallApp />
    </>
  );
}
