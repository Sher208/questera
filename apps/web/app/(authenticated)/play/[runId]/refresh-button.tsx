'use client';

import { useRouter } from 'next/navigation';

export function RefreshButton() {
  const router = useRouter();
  return <button className="button-secondary" type="button" onClick={() => router.refresh()}>Refresh status</button>;
}
