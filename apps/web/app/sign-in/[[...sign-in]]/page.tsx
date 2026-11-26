import { SignIn } from '@clerk/nextjs';
import Link from 'next/link';
import { clerkConfigured } from '../../../auth-config';
import { Brand } from '../../brand';
import { DestinationPhoto } from '../../travel-feature';

export const dynamic = 'force-dynamic';

export default function SignInPage() {
  return (
    <>
      <header className="site-header"><div className="shell public-header"><Brand /></div></header>
      <main className="sign-in-layout">
        <DestinationPhoto />
        <div className="sign-in-form">
          {clerkConfigured ? <SignIn path="/sign-in" routing="path" /> : (
            <section className="panel w-full max-w-md">
              <h1 className="text-2xl font-semibold tracking-tight">Sign-in is unavailable</h1>
              <p className="mt-2 text-muted">Clerk needs to be configured for this deployment.</p>
              <Link className="button-secondary mt-5" href="/status">View service status</Link>
            </section>
          )}
        </div>
      </main>
    </>
  );
}
