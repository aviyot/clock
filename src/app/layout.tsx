import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Clock',
  manifest: '/manifest.webmanifest?v=2',
  icons: {
    icon: '/favicon.ico?v=2',
    apple: '/assets/icons/icon-192x192.png?v=2',
  },
};

export const viewport: Viewport = {
  themeColor: '#1976d2',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <noscript>
          Please enable JavaScript to continue using this application.
        </noscript>
      </body>
    </html>
  );
}
