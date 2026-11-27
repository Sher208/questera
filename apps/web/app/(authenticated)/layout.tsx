import type { ReactNode } from 'react';
import { clerkConfigured } from '../../auth-config';
import { Brand } from '../brand';
import { AccountMenu } from './account-menu';
import { Navigation } from './navigation';

// Clerk's secret and the API origin can be supplied when a standalone image starts.
export const dynamic = 'force-dynamic';

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-30 focus:bg-white focus:p-3">
        Skip to content
      </a>
      <header className="site-header">
        <div className="shell header-inner">
          <Brand />
          <div className="header-controls">
            <Navigation />
            {clerkConfigured && <AccountMenu />}
          </div>
        </div>
      </header>
      <main id="main" className="shell app-main">{children}</main>
    </>
  );
}
