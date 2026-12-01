import { traceHeaders } from '../../../../observability';
import { apiUrl } from '../../../../api-config';
import { auth } from '@clerk/nextjs/server';
import { clerkConfigured } from '../../../../auth-config';

const uuid = '[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}';
const getPaths = new RegExp(`^(?:sessions/${uuid}/(?:events|reference-photos/${uuid})|challenge-runs/${uuid}/(?:events|attempts/${uuid}/photo))$`, 'i');
const postPaths = new RegExp(`^(?:challenge-runs/${uuid}/photos/${uuid}/${uuid}|sessions/${uuid}/reference-photos/${uuid})$`, 'i');

async function forward(request: Request, { params }: { params: Promise<{ operation: string[] }> }) {
  const path = (await params).operation.join('/');
  const upload = request.method === 'POST';
  if (!(upload ? postPaths : getPaths).test(path)) return new Response(null, { status: 404 });
  const site = request.headers.get('sec-fetch-site');
  if (upload && site !== 'same-origin') {
    return new Response(null, { status: 403 });
  }
  if (!clerkConfigured) return new Response(null, { status: 401 });
  const session = await auth();
  const token = session.isAuthenticated ? await session.getToken() : null;
  if (!token) return new Response(null, { status: 401 });
  const headers = new Headers({ ...traceHeaders(), 'X-Request-ID': request.headers.get('x-request-id') ?? crypto.randomUUID(), Authorization: `Bearer ${token}` });
  const options: RequestInit & { duplex?: 'half' } = {
    method: request.method, headers, cache: 'no-store', signal: request.signal,
  };
  if (upload) {
    if (Number(request.headers.get('content-length')) > 8 * 1024 * 1024) {
      return Response.json({ message: 'Choose an image up to 8 MB.' }, { status: 413 });
    }
    headers.set('Content-Type', request.headers.get('content-type') ?? 'application/octet-stream');
    options.body = request.body;
    options.duplex = 'half';
  }
  const challengeId = new URL(request.url).searchParams.get('challengeId');
  const query = path.endsWith('/events') && challengeId ? `?challengeId=${encodeURIComponent(challengeId)}` : '';
  const upstream = await fetch(apiUrl(path + query), options);
  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      'Content-Type': upstream.headers.get('content-type') ?? 'application/octet-stream',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Accel-Buffering': 'no',
    },
  });
}

export { forward as GET, forward as POST };
