import { clerkMiddleware } from '@clerk/nextjs/server';
import { NextResponse, type NextRequest, type NextFetchEvent } from 'next/server';
import { clerkConfigured } from './auth-config';

const authenticate = clerkMiddleware({ signInUrl: '/sign-in' });

export default async function proxy(request: NextRequest, event: NextFetchEvent) {
  const requestId = crypto.randomUUID();
  request.headers.set('x-request-id', requestId);
  if (!clerkConfigured) return NextResponse.next({ request: { headers: request.headers } });

  const response = await authenticate(request, event);
  if (response?.headers.get('x-middleware-rewrite') === request.url) {
    // Clerk attaches auth headers using a self-rewrite. Resume locally even when
    // the browser's hostname differs from the hostname Next.js bound to.
    response.headers.delete('x-middleware-rewrite');
    response.headers.set('x-middleware-next', '1');
  }
  if (response) {
    response.headers.set('X-Request-ID', requestId);
    response.headers.set('x-middleware-request-x-request-id', requestId);
    const overrides = response.headers.get('x-middleware-override-headers');
    response.headers.set('x-middleware-override-headers', [overrides, 'x-request-id'].filter(Boolean).join(','));
  }
  return response;
}

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
};
