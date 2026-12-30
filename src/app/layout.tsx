import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource/lilita-one';
import '@fontsource-variable/baloo-2';
import './globals.css';

export const metadata: Metadata = {
  title: 'Hexbound', description: 'A bright little island game of dice, trading and building, for two to four players or against bots.',
  authors: [{ name: 'AWD Labs' }], creator: 'AWD Labs', publisher: 'AWD Labs', manifest: '/manifest.webmanifest',
  icons: { icon: '/icon-192.png', apple: '/icon-192.png' }, appleWebApp: { capable: true, title: 'Hexbound', statusBarStyle: 'black-translucent' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#00c49a' };
export default function Layout({ children }: { children: ReactNode }) { return <html lang="en-GB"><body>{children}</body></html>; }
