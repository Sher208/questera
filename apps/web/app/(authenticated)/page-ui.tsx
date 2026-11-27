import type { ReactNode } from 'react';

export function PageHeading({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <header className={action ? 'page-heading page-heading-actions' : 'page-heading'}>
      <div className="min-w-0">
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </header>
  );
}

export function SectionPanel({ title, children, className = '' }: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`section-panel ${className}`}>
      <h2 className="section-panel-heading">{title}</h2>
      {children}
    </section>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="section-empty">{children}</p>;
}

const badgeTones = {
  neutral: 'bg-surface text-muted',
  accent: 'bg-blush text-accent',
  success: 'bg-emerald-50 text-emerald-800',
  warning: 'bg-amber-50 text-amber-900',
};

export function StatusBadge({ children, tone = 'neutral' }: {
  children: ReactNode;
  tone?: keyof typeof badgeTones;
}) {
  return (
    <span className={`inline-flex w-fit items-center rounded-full px-2.5 py-1 text-xs leading-snug font-semibold ${badgeTones[tone]}`}>
      {children}
    </span>
  );
}
