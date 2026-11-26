import { SignIn } from '@clerk/nextjs';
import Link from 'next/link';
import { clerkConfigured } from '../../../auth-config';

export const dynamic = 'force-dynamic';

export default function SignInPage() {
  return (
    <main className="grid min-h-dvh place-items-center bg-surface px-4 py-12">
      <div className="grid max-w-full justify-items-center gap-8">
        <span className="brand">Questera</span>
        {clerkConfigured ? <SignIn path="/sign-in" routing="path" /> : (
          <section className="panel max-w-md">
            <h1 className="text-xl font-semibold">Sign-in is unavailable</h1>
            <p className="mt-2 text-muted">Clerk needs to be configured for this deployment.</p>
            <Link className="mt-4 inline-block underline" href="/status">View service status</Link>
          </section>
        )}
      </div>
    </main>
  );
}
