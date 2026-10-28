import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { urlPainel } from '../src/urls';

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
});
