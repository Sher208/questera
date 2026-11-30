'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export function LiveRefresh({ path, challengeId }: { path: string; challengeId?: string }) {
  const router = useRouter();
  useEffect(() => {
    const stream = new EventSource(`/game/${path}/events${challengeId ? `?challengeId=${encodeURIComponent(challengeId)}` : ''}`);
    stream.onmessage = () => router.refresh();
    return () => stream.close();
  }, [path, challengeId, router]);
  return null;
}
