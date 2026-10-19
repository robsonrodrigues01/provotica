import type { Metadata, Viewport } from 'next';
import React from 'react';
import '@provotica/themes/tokens.css';
import './globals.css';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://provotica.com.br';

export const viewport: Viewport = {
  themeColor: '#002BFD',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'Provótica',
    template: '%s | Provótica',
  },
  description: 'SaaS para óticas com provador virtual 3D e catálogo online.',
  applicationName: 'Provótica',
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title: 'Provótica',
    description: 'SaaS para óticas com provador virtual 3D e catálogo online.',
    url: siteUrl,
    siteName: 'Provótica',
    locale: 'pt_BR',
    type: 'website',
    images: [
      {
        url: '/og.png',
        width: 1200,
        height: 630,
        alt: 'Provótica',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Provótica',
    description: 'SaaS para óticas com provador virtual 3D e catálogo online.',
    images: ['/og.png'],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
