import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { FormularioEntrar } from '@/app/(painel)/entrar/formulario-entrar';

vi.mock('@/lib/auth/client', () => ({ authClient: {} }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => vi.unstubAllEnvs());

it.each([[false, false], [true, false], [false, true], [true, true]])(
  'exibe os provedores habilitados (Google %s, Apple %s)',
  (google, apple) => {
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_ENABLED', String(google));
    vi.stubEnv('NEXT_PUBLIC_APPLE_ENABLED', String(apple));
    const html = renderToStaticMarkup(<FormularioEntrar />);
    expect(html.includes('Entrar com Google')).toBe(google);
    expect(html.includes('Entrar com Apple')).toBe(apple);
  },
);
