import { auth } from '@clerk/nextjs/server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { clerkConfigured } from '../../../../auth-config';
import { gameRequest } from '../../game-api';
import { PageHeading, SectionPanel } from '../../page-ui';

async function joinPrivateHunt(form: FormData) {
  'use server';
  const sessionId = form.get('sessionId');
  const inviteCode = form.get('inviteCode');
  const id = typeof sessionId === 'string' ? sessionId.trim() : '';
  const code = typeof inviteCode === 'string' ? inviteCode.trim().toLowerCase() : '';
  const failed = '/explore/join?registration=failed';
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id) || !/^[a-f0-9]{64}$/.test(code)) {
    redirect(failed);
  }
  const response = await gameRequest(`sessions/${id}/registrations`, { inviteCode: code });
  redirect(response.ok ? '/my-hunts' : failed);
}

export default async function JoinPrivateHunt({ searchParams }: {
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
      <PageHeading title="Join a private hunt" description="Enter the session ID and invitation code from your host." />
      <SectionPanel title="Invitation details">
        <form className="section-body grid gap-4" action={joinPrivateHunt}>
          {registration === 'failed' && (
            <p role="alert" className="hunt-feedback">Couldn’t join this hunt. Check the invitation details and confirm registration is open.</p>
          )}
          <label className="grid gap-2 text-sm font-medium">
            Session ID
            <input name="sessionId" className="form-field text-base font-normal" required maxLength={36} autoCapitalize="none" spellCheck={false} />
          </label>
          <label className="grid gap-2 text-sm font-medium">
            Invitation code
            <input name="inviteCode" className="form-field text-base font-normal" required maxLength={64} autoCapitalize="none" spellCheck={false} />
          </label>
          <button className="button sm:justify-self-start">Join private hunt</button>
        </form>
      </SectionPanel>
    </div>
  );
}
