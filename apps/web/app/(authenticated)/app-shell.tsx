'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { Brand } from '../brand';
import { Navigation, workspaceFor, workspaces } from './navigation';

export function AppShell({ children, account, initialCollapsed, preferenceCookie }: {
  children: ReactNode;
  account?: ReactNode;
  initialCollapsed: boolean;
  preferenceCookie: string;
}) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const pathname = usePathname();
  const workspace = workspaceFor(pathname);
  const ToggleIcon = collapsed ? ChevronRight : ChevronLeft;
  const toggleLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar';

  function toggleSidebar() {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${preferenceCookie}=${next ? '1' : '0'}; Path=/; Max-Age=31536000; SameSite=Lax`;
  }

  return (
    <div className="app-shell" data-sidebar-collapsed={collapsed}>
      <a href="#main" className="skip-link">Skip to content</a>
      <header className="app-sidebar">
        <Brand href={workspaces[workspace].href} />
        <Navigation {...{ collapsed, pathname, workspace }} />
        <button type="button" className="icon-button sidebar-toggle" aria-label={toggleLabel}
          aria-controls="app-navigation" aria-expanded={!collapsed} title={toggleLabel} onClick={toggleSidebar}>
          <ToggleIcon aria-hidden="true" />
        </button>
        {account}
      </header>
      <main id="main" tabIndex={-1} className="shell app-main">{children}</main>
    </div>
  );
}
