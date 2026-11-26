import Link from 'next/link';

export function Compass() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="m15.5 6.5-2 7-5 4 2-7z" />
    </svg>
  );
}

export function Brand() {
  return <Link href="/" className="brand"><Compass />Questera</Link>;
}
