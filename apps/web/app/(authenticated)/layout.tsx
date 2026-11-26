import { UserButton } from '@clerk/nextjs';
import { auth } from '@clerk/nextjs/server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { clerkConfigured } from '../../auth-config';
import { Navigation } from './navigation';

export default async function AppLayout({ children }: { children: ReactNode }) {
  if (!clerkConfigured) redirect('/sign-in');
  const session = await auth();
  if (!session.isAuthenticated) return session.redirectToSignIn();

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-30 focus:bg-white focus:p-3">
        Skip to content
      </a>
      <header className="border-b border-line bg-white">
        <div className="shell flex h-16 items-center justify-between gap-4 md:h-20">
          <Link href="/explore" className="brand">Questera</Link>
          <Navigation />
          <div className="grid min-w-9 justify-end"><UserButton /></div>
        </div>
      </header>
      <main id="main" className="shell pb-32 pt-10 md:py-16">{children}</main>
    </>
  );
}
