import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { CustomAnalytics } from "./custom-analytics";

export const metadata: Metadata = {
  title: 'Clock',
  description: 'A minimal fullscreen digital clock that works offline.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.ico' },
      { url: '/assets/favicon.png', type: 'image/png' },
    ],
    apple: '/assets/icons/icon-192x192.png',
  },
};

export const viewport: Viewport = {
  themeColor: '#000000',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <noscript>
          Please enable JavaScript to continue using this application.
        </noscript>
        <CustomAnalytics />
      </body>
    </html>
  );
}
