import { ClerkProvider } from '@clerk/nextjs';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { clerkConfigured } from '../auth-config';
import './globals.css';

export const metadata: Metadata = { title: 'Questera' };
export const viewport: Viewport = { viewportFit: 'cover' };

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
              variables: {
                colorPrimary: 'var(--color-accent)',
                borderRadius: 'var(--radius-control)',
              },
              elements: {
                cardBox: { boxShadow: 'var(--shadow-panel)', border: '1px solid var(--color-line)' },
                formFieldInput: { minHeight: '2.75rem', fontSize: '1rem' },
                formFieldLabel: { fontSize: '.875rem' },
                formButtonPrimary: 'min-h-11',
                socialButtonsBlockButton: 'min-h-11',
              },
            }}
          >
            {children}
          </ClerkProvider>
        ) : children}
      </body>
    </html>
  );
}
