import type { Metadata } from 'next';
import React from 'react';
import '@provotica/themes/tokens.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'Provotica',
  description: 'SaaS para oticas',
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
