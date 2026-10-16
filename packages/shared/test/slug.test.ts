import { describe, it, expect } from 'vitest';
import {
  validarSlug,
  normalizarSlug,
  PALAVRAS_RESERVADAS,
  ehPalavraReservada,
  hostParaRota,
} from '../src/index.js';

describe('PALAVRAS_RESERVADAS', () => {
  it('deve conter pelo menos 30 itens', () => {
    expect(PALAVRAS_RESERVADAS.length).toBeGreaterThanOrEqual(30);
  });

  it('deve identificar palavras reservadas corretamente', () => {
    expect(ehPalavraReservada('admin')).toBe(true);
    expect(ehPalavraReservada('ADMIN')).toBe(true);
    expect(ehPalavraReservada('otica-central')).toBe(false);
  });
});

describe('normalizarSlug', () => {
  it('deve converter maiusculas e acentos em slug limpo', () => {
    expect(normalizarSlug('Ótica São José')).toBe('otica-sao-jose');
    expect(normalizarSlug('Visão & Foco 2026!')).toBe('visao-foco-2026');
  });

  it('deve remover hifens no inicio e fim e duplicados', () => {
    expect(normalizarSlug('---otica---barbosa---')).toBe('otica-barbosa');
  });

  it('deve retornar string vazia para entrada vazia', () => {
    expect(normalizarSlug('')).toBe('');
  });
});

describe('validarSlug', () => {
  it('deve aceitar slugs validos', () => {
    expect(validarSlug('otica-sao-jose').valido).toBe(true);
    expect(validarSlug('luz100').valido).toBe(true);
  });

  it('deve rejeitar slugs com menos de 3 caracteres', () => {
    const res = validarSlug('ab');
    expect(res.valido).toBe(false);
    expect(res.erro).toMatch(/minimo 3 caracteres/i);
  });

  it('deve rejeitar slugs com mais de 50 caracteres', () => {
    const res = validarSlug('a'.repeat(51));
    expect(res.valido).toBe(false);
    expect(res.erro).toMatch(/maximo 50 caracteres/i);
  });

  it('deve rejeitar caracteres invalidos', () => {
    expect(validarSlug('otica_sao_jose').valido).toBe(false);
    expect(validarSlug('otica sao jose').valido).toBe(false);
    expect(validarSlug('-otica').valido).toBe(false);
    expect(validarSlug('otica-').valido).toBe(false);
  });

  it('deve rejeitar palavras reservadas', () => {
    const res = validarSlug('admin');
    expect(res.valido).toBe(false);
    expect(res.erro).toMatch(/reservado/i);
  });
});

describe('hostParaRota', () => {
  it('deve mapear subdominios de loja em producao', () => {
    expect(hostParaRota('otica-sao-jose.provotica.com.br')).toEqual({
      tipo: 'loja',
      slug: 'otica-sao-jose',
    });
  });

  it('deve mapear subdominios de loja em desenvolvimento local', () => {
    expect(hostParaRota('otica-sao-jose.localhost:3000')).toEqual({
      tipo: 'loja',
      slug: 'otica-sao-jose',
    });
  });

  it('deve mapear dominios raiz ou do app principal', () => {
    expect(hostParaRota('provotica.com.br')).toEqual({ tipo: 'app' });
    expect(hostParaRota('www.provotica.com.br')).toEqual({ tipo: 'app' });
    expect(hostParaRota('app.provotica.com.br')).toEqual({ tipo: 'app' });
    expect(hostParaRota('localhost:3000')).toEqual({ tipo: 'app' });
    expect(hostParaRota('app.localhost:3000')).toEqual({ tipo: 'app' });
  });

  it('deve tratar subdominios reservados como app', () => {
    expect(hostParaRota('admin.provotica.com.br')).toEqual({ tipo: 'app' });
    expect(hostParaRota('api.localhost:3000')).toEqual({ tipo: 'app' });
  });

  it('deve retornar desconhecido para hosts invalidos ou vazios', () => {
    expect(hostParaRota(undefined)).toEqual({ tipo: 'desconhecido' });
    expect(hostParaRota('')).toEqual({ tipo: 'desconhecido' });
    expect(hostParaRota('outrodominio.com.br')).toEqual({ tipo: 'desconhecido' });
    expect(hostParaRota('a.b.provotica.com.br')).toEqual({ tipo: 'desconhecido' });
  });
});
