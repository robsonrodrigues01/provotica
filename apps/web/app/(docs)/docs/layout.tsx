import type { Metadata } from 'next';
import React from 'react';
import { DocsShell } from './_components/DocsShell';
import './docs.css';

export const metadata: Metadata = {
  title: {
    default: 'Documentação v1',
    template: '%s — Documentação v1 | Provótica',
  },
  description:
    'Documentação técnica v1 da Provótica: API de geração 3D, Webhooks assinados por HMAC, requisitos de fotos e Embed do provador virtual.',
};

export default function DocsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DocsShell>{children}</DocsShell>;
}
