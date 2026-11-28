import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { urlCatalogo, urlPainel, urlSite } from '../src/urls';

describe('urlPainel (@provotica/shared)', () => {
  const env = process.env;
  const original = { app: env.NEXT_PUBLIC_APP_URL, node: env.NODE_ENV };

  beforeEach(() => {
    delete env.NEXT_PUBLIC_APP_URL;
    (env as Record<string, string | undefined>).NODE_ENV = 'test';
  });

  afterEach(() => {
    env.NEXT_PUBLIC_APP_URL = original.app;
    (env as Record<string, string | undefined>).NODE_ENV = original.node;
    if (original.app === undefined) delete env.NEXT_PUBLIC_APP_URL;
  });

  it('usa o painel local fora da producao', () => {
    expect(urlPainel('/cadastro')).toBe('http://app.localhost:3000/cadastro');
    expect(urlPainel('entrar')).toBe('http://app.localhost:3000/entrar');
  });

  it('usa app.provotica.com.br em producao', () => {
    (env as Record<string, string | undefined>).NODE_ENV = 'production';
    expect(urlPainel('/entrar')).toBe('https://app.provotica.com.br/entrar');
  });

  it('respeita NEXT_PUBLIC_APP_URL sem barra final', () => {
    env.NEXT_PUBLIC_APP_URL = 'https://painel.exemplo.com/';
    expect(urlPainel('/cadastro')).toBe('https://painel.exemplo.com/cadastro');
    expect(urlPainel()).toBe('https://painel.exemplo.com');
  });

  it('mantém entrada, cadastro e termos no host de produção da Vercel quando não há domínio próprio', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', undefined);
    vi.stubEnv('NEXT_PUBLIC_DOMINIO_BASE', undefined);
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'provotica.vercel.app');
    try {
      expect(urlPainel('/entrar')).toBe('https://provotica.vercel.app/entrar');
      expect(urlPainel('/cadastro')).toBe('https://provotica.vercel.app/cadastro');
      expect(urlSite('/termos')).toBe('https://provotica.vercel.app/termos');
      expect(urlCatalogo('otica-demo')).toBe('https://provotica.vercel.app/lojas/otica-demo');
      expect(urlCatalogo('otica-demo', 'provotica.com.br')).toBe('https://otica-demo.provotica.com.br');
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe('urlCatalogo em producao sem dominio configurado', () => {
  const env = process.env as Record<string, string | undefined>;
  const original = { dominio: env.NEXT_PUBLIC_DOMINIO_BASE, node: env.NODE_ENV };

  afterEach(() => {
    env.NEXT_PUBLIC_DOMINIO_BASE = original.dominio;
    if (original.dominio === undefined) delete env.NEXT_PUBLIC_DOMINIO_BASE;
    env.NODE_ENV = original.node;
  });

  it('usa provotica.com.br em vez de localhost', async () => {
    const { urlCatalogo } = await import('../src/urls');
    delete env.NEXT_PUBLIC_DOMINIO_BASE;
    env.NODE_ENV = 'production';
    expect(urlCatalogo('otica-demo')).toBe('https://otica-demo.provotica.com.br');
  });
});
