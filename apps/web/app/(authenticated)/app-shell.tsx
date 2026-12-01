'use client';

import Link from 'next/link';
import { ChevronLeft, ChevronRight, Compass, Settings2 } from 'lucide-react';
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
    <div className="app-shell" data-sidebar-collapsed={collapsed} data-workspace={workspace}>
      <a href="#main" className="skip-link">Skip to content</a>
      <header className="app-sidebar">
        <Brand href={workspaces[workspace].href} />
        <div className="sidebar-context"><span className="eyebrow">Your workspace</span><strong>{workspaces[workspace].name}</strong></div>
        <Navigation {...{ collapsed, pathname, workspace }} />

        <button type="button" className="icon-button sidebar-toggle" aria-label={toggleLabel}
          aria-controls="app-navigation" aria-expanded={!collapsed} title={toggleLabel} onClick={toggleSidebar}>
          <ToggleIcon aria-hidden="true" />
        </button>
        {account}
      </header>
      <div className="app-content">
        <div className="workspace-bar">
          <span className="workspace-caption">Questera / {workspaces[workspace].name}</span>
          <nav className="workspace-switch" aria-label="Switch workspace">
            <Link href="/explore" aria-current={workspace === 'player' ? 'true' : undefined}><Compass aria-hidden="true" />Player</Link>
            <Link href="/gamemaster" aria-current={workspace === 'gamemaster' ? 'true' : undefined}><Settings2 aria-hidden="true" />Gamemaster</Link>
          </nav>
        </div>
        <main id="main" tabIndex={-1} className="shell app-main">{children}</main>
      </div>
    </div>
  );
}
