import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse, type NextRequest, type NextFetchEvent } from 'next/server';
import { clerkConfigured } from './auth-config';

const isPublic = createRouteMatcher(['/', '/sign-in(.*)', '/status']);
const authenticate = clerkMiddleware(async (auth, request) => {
  if (!isPublic(request)) {
    const session = await auth();
    if (!session.isAuthenticated) return session.redirectToSignIn();
  }
}, { signInUrl: '/sign-in' });

export default function proxy(request: NextRequest, event: NextFetchEvent) {
  if (clerkConfigured) return authenticate(request, event);
  if (!isPublic(request)) return NextResponse.redirect(new URL('/sign-in', request.url));
  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
};
