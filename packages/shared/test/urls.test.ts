import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { urlCatalogo } from '../src/urls.js';

describe('URLs do Catalogo (@provotica/shared)', () => {
  const processRef = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process;
  const envOriginal = processRef?.env?.NEXT_PUBLIC_DOMINIO_BASE;

  beforeEach(() => {
    if (processRef?.env) {
      delete processRef.env.NEXT_PUBLIC_DOMINIO_BASE;
    }
  });

  afterEach(() => {
    if (processRef?.env) {
      if (envOriginal !== undefined) {
        processRef.env.NEXT_PUBLIC_DOMINIO_BASE = envOriginal;
      } else {
        delete processRef.env.NEXT_PUBLIC_DOMINIO_BASE;
      }
    }
  });

  it('deve gerar URL de desenvolvimento com http e localhost:3000 por padrao', () => {
    expect(urlCatalogo('otica-sao-jose')).toBe('http://otica-sao-jose.localhost:3000');
    expect(urlCatalogo('visao-clara')).toBe('http://visao-clara.localhost:3000');
  });

  it('deve gerar URL de producao com https quando dominioBase for informado por parametro', () => {
    expect(urlCatalogo('otica-sao-jose', 'provotica.com.br')).toBe(
      'https://otica-sao-jose.provotica.com.br'
    );
  });

  it('deve gerar URL de producao com https quando NEXT_PUBLIC_DOMINIO_BASE estiver definida', () => {
    if (processRef?.env) {
      processRef.env.NEXT_PUBLIC_DOMINIO_BASE = 'provotica.com.br';
    }
    expect(urlCatalogo('otica-sao-jose')).toBe('https://otica-sao-jose.provotica.com.br');
  });

  it('deve limpar protocolos ou pontos extras passados no dominioBase', () => {
    expect(urlCatalogo('otica-sao-jose', 'https://provotica.com.br')).toBe(
      'https://otica-sao-jose.provotica.com.br'
    );
    expect(urlCatalogo('otica-sao-jose', '.provotica.com.br')).toBe(
      'https://otica-sao-jose.provotica.com.br'
    );
  });
});
