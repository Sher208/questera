import Image from 'next/image';
import type { ReactNode } from 'react';
import { StatusBadge } from './page-ui';

const covers = ['park-trail', 'city-street', 'landmark-arch', 'compass'] as const;

export function HuntCard({ sessionId, title, status, tone, children, footer, eager, active, anchor }: {
  sessionId: string;
  title: string;
  status: string;
  tone: 'neutral' | 'accent' | 'success' | 'warning';
  children: ReactNode;
  footer?: ReactNode;
  eager?: boolean;
  active?: boolean;
  anchor?: boolean;
}) {
  // Keep the same decorative cover across player views and pagination.
  let hash = 0;
  for (const character of sessionId) hash = (Math.imul(hash, 31) + character.charCodeAt(0)) | 0;
  const cover = covers[(hash >>> 0) % covers.length];

  return (
    <article id={anchor ? `hunt-${sessionId}` : undefined}
      className="hunt-card" data-active={active || undefined}>
      <div className="hunt-card-cover" data-cover={cover}>
        <Image src={`/illustrations/${cover}.webp`} alt="" width={880} height={496}
          loading={eager ? 'eager' : 'lazy'} unoptimized />
      </div>
      <div className="hunt-card-body">
        <header>
          <h3>{title}</h3>
          <StatusBadge tone={tone}>{status}</StatusBadge>
        </header>
        {children}
      </div>
      {footer && <footer className="hunt-card-footer">{footer}</footer>}
    </article>
  );
}
