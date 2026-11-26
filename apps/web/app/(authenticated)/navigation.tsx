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
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
              strokeLinecap="round" strokeLinejoin="round" className="size-5 md:hidden">
              <path d={icon} />
            </svg>
            {name}
          </Link>
        );
      })}
    </nav>
  );
}
