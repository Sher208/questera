import { auth } from '@clerk/nextjs/server';
import { sessionJoinKeySchema } from '@questera/contracts';
import { redirect } from 'next/navigation';
import { clerkConfigured } from '../../../../auth-config';
import { gameRequest } from '../../game-api';
import { BackLink, PageHeading, SectionPanel } from '../../page-ui';
import { SubmitButton } from '../../submit-button';

async function joinHunt(form: FormData) {
  'use server';
  const failed = '/explore/join?registration=failed';
  const key = sessionJoinKeySchema.safeParse(form.get('key'));
  if (!key.success) redirect('/explore/join?registration=invalid');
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
  const error = registration === 'invalid' ? 'Paste the complete hunt key from your invitation.'
    : registration === 'failed' ? 'Couldn’t join this hunt. Check the key and confirm registration is open.' : null;
  return (
    <div className="mx-auto max-w-xl">
      <BackLink href="/explore">Explore</BackLink>
      <PageHeading title="Join with a hunt key" description="Paste the hunt key your host shared." />
      <SectionPanel title="Invitation details">
        <form className="section-body grid gap-4" action={joinHunt}>
          {error && <p id="hunt-key-error" role="alert" className="hunt-feedback">{error}</p>}
          <label className="grid gap-2 text-sm font-medium">
            Hunt key
            <input name="key" className="form-field text-base font-normal" required maxLength={101}
              aria-invalid={error ? true : undefined} aria-describedby={error ? 'hunt-key-error' : undefined} autoCapitalize="none" autoComplete="off" spellCheck={false} />
          </label>
          <SubmitButton pendingLabel="Joining…" className="button sm:justify-self-start">Join hunt</SubmitButton>
        </form>
      </SectionPanel>
    </div>
  );
}
