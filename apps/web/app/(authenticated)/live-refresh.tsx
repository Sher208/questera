'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export function LiveRefresh({ path }: { path: string }) {
  const router = useRouter();
  useEffect(() => {
    const stream = new EventSource(`/game/${path}/events`);
    stream.onmessage = () => router.refresh();
    return () => stream.close();
  }, [path, router]);
  return null;
}
