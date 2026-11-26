import { ClerkProvider } from '@clerk/nextjs';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { clerkConfigured } from '../auth-config';
import './globals.css';

export const metadata: Metadata = { title: 'Questera' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {clerkConfigured ? (
          <ClerkProvider
            signInUrl="/sign-in"
            signInFallbackRedirectUrl="/explore"
            signUpFallbackRedirectUrl="/explore"
            appearance={{
              variables: { colorPrimary: '#b82f49', borderRadius: '0.75rem' },
              elements: { cardBox: 'shadow-sm border border-line' },
            }}
          >
            {children}
          </ClerkProvider>
        ) : children}
      </body>
    </html>
  );
}
