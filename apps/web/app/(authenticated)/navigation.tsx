'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Activity, ClipboardList, Compass, Pencil } from 'lucide-react';

const groups = [
  { label: 'Play', links: [
    { slug: 'explore', name: 'Explore', icon: Compass },
    { slug: 'my-hunts', name: 'My Hunts', icon: ClipboardList },
  ] },
  { label: 'Host', links: [
    { slug: 'studio', name: 'Studio', icon: Pencil },
    { slug: 'live', name: 'Live', icon: Activity },
  ] },
];

export function Navigation() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main navigation" className="navigation">
      <div className="nav-groups">
        {groups.map(({ label, links }) => (
          <div className="nav-group" key={label}>
            <p className="nav-group-label">{label}</p>
            <ul aria-label={label}>
              {links.map(({ slug, name, icon: Icon }) => {
                const href = `/${slug}`;
                const active = pathname === href || pathname.startsWith(`${href}/`)
                  || (slug === 'my-hunts' && pathname.startsWith('/play/'));
                return (
                  <li key={href}>
                    <Link href={href} aria-current={active ? 'page' : undefined} className="nav-link">
                      <Icon aria-hidden="true" className="nav-icon" />
                      {name}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}
