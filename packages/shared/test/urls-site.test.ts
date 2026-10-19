import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { urlSite } from '../src/urls';

describe('urlSite (@provotica/shared)', () => {
  const processRef = (
    globalThis as unknown as {
      process?: { env?: Record<string, string | undefined> };
    }
  ).process;

  const siteUrlOriginal = processRef?.env?.NEXT_PUBLIC_SITE_URL;
  const nodeEnvOriginal = processRef?.env?.NODE_ENV;

  beforeEach(() => {
    if (processRef?.env) {
      delete processRef.env.NEXT_PUBLIC_SITE_URL;
      delete processRef.env.NODE_ENV;
    }
  });

  afterEach(() => {
    if (processRef?.env) {
      if (siteUrlOriginal !== undefined) {
        processRef.env.NEXT_PUBLIC_SITE_URL = siteUrlOriginal;
      } else {
        delete processRef.env.NEXT_PUBLIC_SITE_URL;
      }

      if (nodeEnvOriginal !== undefined) {
        processRef.env.NODE_ENV = nodeEnvOriginal;
      } else {
        delete processRef.env.NODE_ENV;
      }
    }
  });

  it('deve usar http://localhost:3000 por padrao em desenvolvimento', () => {
    expect(urlSite()).toBe('http://localhost:3000');
    expect(urlSite('')).toBe('http://localhost:3000');
    expect(urlSite('/termos')).toBe('http://localhost:3000/termos');
    expect(urlSite('/privacidade')).toBe('http://localhost:3000/privacidade');
    expect(urlSite('/reembolso')).toBe('http://localhost:3000/reembolso');
  });

  it('deve formatar caminho sem barra inicial corretamente', () => {
    expect(urlSite('termos')).toBe('http://localhost:3000/termos');
    expect(urlSite('privacidade')).toBe('http://localhost:3000/privacidade');
  });

  it('deve retornar http://localhost:3000/ quando caminho for barra', () => {
    expect(urlSite('/')).toBe('http://localhost:3000/');
  });

  it('deve usar https://provotica.com.br quando NODE_ENV for production e sem variavel explicita', () => {
    if (processRef?.env) {
      processRef.env.NODE_ENV = 'production';
    }

    expect(urlSite()).toBe('https://provotica.com.br');
    expect(urlSite('/termos')).toBe('https://provotica.com.br/termos');
    expect(urlSite('/privacidade')).toBe('https://provotica.com.br/privacidade');
    expect(urlSite('/reembolso')).toBe('https://provotica.com.br/reembolso');
  });

  it('deve respeitar NEXT_PUBLIC_SITE_URL quando definida', () => {
    if (processRef?.env) {
      processRef.env.NEXT_PUBLIC_SITE_URL = 'https://preview.provotica.com.br';
    }

    expect(urlSite()).toBe('https://preview.provotica.com.br');
    expect(urlSite('/termos')).toBe('https://preview.provotica.com.br/termos');
  });

  it('deve remover barras finais de NEXT_PUBLIC_SITE_URL', () => {
    if (processRef?.env) {
      processRef.env.NEXT_PUBLIC_SITE_URL = 'https://preview.provotica.com.br///';
    }

    expect(urlSite('/privacidade')).toBe('https://preview.provotica.com.br/privacidade');
  });
});
