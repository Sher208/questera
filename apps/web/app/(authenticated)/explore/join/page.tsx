import { auth } from '@clerk/nextjs/server';
import { sessionJoinKeySchema } from '@questera/contracts';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { clerkConfigured } from '../../../../auth-config';
import { gameRequest } from '../../game-api';
import { PageHeading, SectionPanel } from '../../page-ui';

async function joinHunt(form: FormData) {
  'use server';
  const failed = '/explore/join?registration=failed';
  const key = sessionJoinKeySchema.safeParse(form.get('key'));
  if (!key.success) redirect(failed);
  const { sessionId, inviteCode } = key.data;
  const response = await gameRequest(`sessions/${sessionId}/registrations`, { inviteCode });
  redirect(response.ok ? '/my-hunts' : failed);
}

export default async function JoinHunt({ searchParams }: {
  searchParams: Promise<{ registration?: string }>;
}) {
  if (!clerkConfigured) redirect('/sign-in');
  const session = await auth();
  if (!session.isAuthenticated) return session.redirectToSignIn();

  const { registration } = await searchParams;
  return (
    <div className="mx-auto max-w-xl">
      <Link href="/explore" className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted hover:text-accent">
        <span aria-hidden="true">←</span> Explore
      </Link>
      <PageHeading title="Join with a hunt key" description="Paste the hunt key your host shared." />
      <SectionPanel title="Invitation details">
        <form className="section-body grid gap-4" action={joinHunt}>
          {registration === 'failed' && (
            <p role="alert" className="hunt-feedback">Couldn’t join this hunt. Check the invitation details and confirm registration is open.</p>
          )}
          <label className="grid gap-2 text-sm font-medium">
            Hunt key
            <input name="key" className="form-field text-base font-normal" required maxLength={101} autoCapitalize="none" autoComplete="off" spellCheck={false} />
          </label>
          <button className="button sm:justify-self-start">Join hunt</button>
        </form>
      </SectionPanel>
    </div>
  );
}
