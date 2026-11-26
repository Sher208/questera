'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { sections } from './sections';

export function Navigation() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main navigation" className="navigation">
      {sections.map(({ slug, name, icon }) => {
        const href = `/${slug}`;
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link key={href} href={href} aria-current={active ? 'page' : undefined} className="nav-link">
            <span className="nav-waypoint" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65"
                strokeLinecap="round" strokeLinejoin="round">
                <path d={icon} />
              </svg>
            </span>
            <span className="nav-label">{name}</span>
          </Link>
        );
      })}
    </nav>
  );
}
