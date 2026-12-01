import { traceHeaders } from '../observability';
import { ClerkProvider } from '@clerk/nextjs';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { clerkConfigured } from '../auth-config';
import { PwaProvider } from './pwa-provider';
import './globals.css';

export function generateMetadata(): Metadata {
  return {
    title: 'Questera',
    description: 'Create, discover and play real-world adventures.',
    appleWebApp: { capable: true, title: 'Questera', statusBarStyle: 'default' },
    icons: { icon: '/icons/compass.svg', apple: '/icons/apple-touch-icon.png' },
    other: traceHeaders(),
  };
}
export const viewport: Viewport = { viewportFit: 'cover', themeColor: '#2746cf' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <PwaProvider>
          {clerkConfigured ? (
            <ClerkProvider
              signInUrl="/sign-in"
              signInFallbackRedirectUrl="/explore"
              signUpFallbackRedirectUrl="/explore"
              appearance={{
                variables: {
                  colorPrimary: 'var(--color-accent)',
                  colorForeground: 'var(--color-ink)',
                  colorMutedForeground: 'var(--color-muted)',
                  colorDanger: 'var(--color-danger)',
                  borderRadius: 'var(--radius-control)',
                },
                elements: {
                  cardBox: { boxShadow: 'var(--shadow-panel)', border: '1px solid var(--color-line)' },
                  headerTitle: { fontFamily: 'var(--font-display)', fontWeight: '800' },
                  formFieldInput: { minHeight: '2.75rem', fontSize: '1rem', borderColor: 'var(--color-control)' },
                  formFieldLabel: { fontSize: '.875rem' },
                  formButtonPrimary: 'min-h-11',
                  socialButtonsBlockButton: 'min-h-11',
                },
              }}
            >
              {children}
            </ClerkProvider>
          ) : children}
        </PwaProvider>
      </body>
    </html>
  );
}
