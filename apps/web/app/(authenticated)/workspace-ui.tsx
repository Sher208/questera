import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';

export function WorkspaceAction({ href, icon: Icon, title, description }: {
  href: string;
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <Link className="workspace-action" href={href}>
      <span className="action-icon"><Icon aria-hidden="true" /></span>
      <div><h2>{title}</h2><p>{description}</p></div>
    </Link>
  );
}
