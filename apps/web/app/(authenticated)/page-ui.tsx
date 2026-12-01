import Link from 'next/link';
import type { ReactNode, Ref } from 'react';
import type { LucideIcon } from 'lucide-react';

export function PageHeading({ title, description, action, headingRef, className = '' }: {
  title: string;
  description?: string;
  action?: ReactNode;
  headingRef?: Ref<HTMLHeadingElement>;
  className?: string;
}) {
  return (
    <header className={`page-heading ${action ? 'page-heading-actions' : ''} ${className}`}>
      <div className="min-w-0">
        <h1 ref={headingRef} tabIndex={headingRef ? -1 : undefined}>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </header>
  );
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="back-link">{children}</Link>;
}

export function SectionPanel({ title, children, id, className = '' }: {
  title: string;
  children: ReactNode;
  id?: string;
  className?: string;
}) {
  return (
    <section id={id} className={`section-panel ${className}`}>
      <h2 className="section-panel-heading">{title}</h2>
      {children}
    </section>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="section-empty">{children}</p>;
}

export function EmptyCard({ icon: Icon, title, children, action, heading: Heading = 'h3' }: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
  action?: ReactNode;
  heading?: 'h2' | 'h3';
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><Icon aria-hidden="true" /></span>
      <div className="empty-state-copy min-w-0">
        <Heading>{title}</Heading>
        <p>{children}</p>
      </div>
      {action}
    </div>
  );
}

export function StatusBadge({ children, tone = 'neutral' }: {
  children: ReactNode;
  tone?: 'neutral' | 'accent' | 'success' | 'warning';
}) {
  return <span className="status-badge" data-tone={tone}>{children}</span>;
}
