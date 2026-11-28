'use client';

import Link from 'next/link';
import { CalendarDays, ClipboardList, Compass, Gamepad2, LayoutDashboard, Pencil, Settings2 } from 'lucide-react';

export const workspaces = {
  player: {
    name: 'Player',
    href: '/explore',
    icon: Gamepad2,
    links: [
      { href: '/explore', name: 'Explore', icon: Compass },
      { href: '/my-hunts', name: 'My Hunts', icon: ClipboardList },
    ],
  },
  gamemaster: {
    name: 'Gamemaster',
    href: '/gamemaster',
    icon: Settings2,
    links: [
      { href: '/gamemaster', name: 'Overview', icon: LayoutDashboard },
      { href: '/studio', name: 'Studio', icon: Pencil },
      { href: '/live', name: 'Sessions', icon: CalendarDays },
    ],
  },
};

type Workspace = keyof typeof workspaces;

function within(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function workspaceFor(pathname: string): Workspace {
  return workspaces.gamemaster.links.some(({ href }) => within(pathname, href)) ? 'gamemaster' : 'player';
}

export function Navigation({ collapsed, pathname, workspace }: {
  collapsed: boolean;
  pathname: string;
  workspace: Workspace;
}) {
  const { name, links } = workspaces[workspace];

  return (
    <>
      <nav id="app-navigation" aria-label={`${name} navigation`} className="navigation" data-workspace={workspace}>
        <ul className="nav-items">
          {links.map(({ href, name, icon: Icon }) => {
            const active = within(pathname, href) || (href === '/my-hunts' && pathname.startsWith('/play/'));
            return (
              <li key={href}>
                <Link href={href} aria-current={active ? 'page' : undefined} className="nav-link"
                  title={collapsed ? name : undefined}>
                  <Icon aria-hidden="true" className="nav-icon" />
                  <span className="nav-label">{name}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
