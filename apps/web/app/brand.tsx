import Link from 'next/link';
import { Compass } from 'lucide-react';

export function Brand({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="brand">
      <span className="brand-mark"><Compass aria-hidden="true" /></span>
      <span className="brand-wordmark">Questera</span>
    </Link>
  );
}
