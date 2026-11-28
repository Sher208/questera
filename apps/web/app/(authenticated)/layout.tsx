import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { clerkConfigured } from '../../auth-config';
import { AccountMenu } from './account-menu';
import { AppShell } from './app-shell';

// Clerk's secret and the API origin can be supplied when a standalone image starts.
export const dynamic = 'force-dynamic';

const preferenceCookie = 'questera-sidebar-collapsed';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const initialCollapsed = (await cookies()).get(preferenceCookie)?.value === '1';
  return (
    <AppShell initialCollapsed={initialCollapsed} preferenceCookie={preferenceCookie}
      account={clerkConfigured ? <AccountMenu /> : undefined}>
      {children}
    </AppShell>
  );
}
