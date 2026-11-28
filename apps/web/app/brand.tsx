import Link from 'next/link';
import { Compass } from 'lucide-react';

export function Brand() {
  return <Link href="/" className="brand"><span className="brand-mark"><Compass aria-hidden="true" /></span>Questera</Link>;
}
