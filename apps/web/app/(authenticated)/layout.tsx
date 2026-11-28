import type { ReactNode } from 'react';
import { clerkConfigured } from '../../auth-config';
import { Brand } from '../brand';
import { AccountMenu } from './account-menu';
import { Navigation } from './navigation';

// Clerk's secret and the API origin can be supplied when a standalone image starts.
export const dynamic = 'force-dynamic';

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <a href="#main" className="skip-link">Skip to content</a>
      <header className="app-sidebar">
        <Brand />
        <Navigation />
        {clerkConfigured && <AccountMenu />}
      </header>
      <main id="main" tabIndex={-1} className="shell app-main">{children}</main>
    </div>
  );
}
