import { describe, it, expect } from 'vitest';
import {
  validarSlug,
  normalizarSlug,
  PALAVRAS_RESERVADAS,
  PALAVRAS_OFENSIVAS,
  ehPalavraReservada,
  ehPalavraOfensiva,
  normalizarLeet,
  hostParaRota,
} from '../src/index';

describe('PALAVRAS_RESERVADAS', () => {
  it('deve conter pelo menos 30 itens', () => {
    expect(PALAVRAS_RESERVADAS.length).toBeGreaterThanOrEqual(30);
  });

  it('deve identificar palavras reservadas corretamente', () => {
    expect(ehPalavraReservada('admin')).toBe(true);
    expect(ehPalavraReservada('ADMIN')).toBe(true);
    expect(ehPalavraReservada('otica-central')).toBe(false);
  });

  it('deve bloquear os subdominios reservados das superficies da plataforma', () => {
    const superficies = ['empresas', 'docs', 'console', 'embed', 'interno', 'api'];
    for (const slug of superficies) {
      expect(PALAVRAS_RESERVADAS).toContain(slug);
      expect(ehPalavraReservada(slug)).toBe(true);
      const res = validarSlug(slug);
      expect(res.valido, `esperava '${slug}' bloqueado`).toBe(false);
      expect(res.motivo, `esperava motivo 'reservado' para '${slug}'`).toBe('reservado');
    }
  });
});

describe('PALAVRAS_OFENSIVAS', () => {
  it('deve conter pelo menos 120 itens', () => {
    expect(PALAVRAS_OFENSIVAS.length).toBeGreaterThanOrEqual(120);
  });

  it('deve conter apenas termos em minusculas e sem acento', () => {
    for (const palavra of PALAVRAS_OFENSIVAS) {
      expect(palavra).toBe(palavra.toLowerCase());
      expect(palavra).toBe(palavra.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
    }
  });

  it('deve ser exportada no index', () => {
    expect(Array.isArray(PALAVRAS_OFENSIVAS)).toBe(true);
  });
});

describe('normalizarLeet', () => {
  it('deve substituir caracteres numericos por letras equivalentes', () => {
    expect(normalizarLeet('put4')).toBe('puta');
    expect(normalizarLeet('c0rn0')).toBe('corno');
    expect(normalizarLeet('b0st4')).toBe('bosta');
    expect(normalizarLeet('v14d0')).toBe('viado');
    expect(normalizarLeet('m3rd4')).toBe('merda');
    expect(normalizarLeet('c4c373')).toBe('cacete');
    expect(normalizarLeet('54f4d0')).toBe('safado');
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
    expect(res.motivo).toBe('invalido');
    expect(res.erro).toMatch(/minimo 3 caracteres/i);
  });

  it('deve rejeitar slugs com mais de 50 caracteres', () => {
    const res = validarSlug('a'.repeat(51));
    expect(res.valido).toBe(false);
    expect(res.motivo).toBe('invalido');
    expect(res.erro).toMatch(/maximo 50 caracteres/i);
  });

  it('deve rejeitar caracteres invalidos', () => {
    expect(validarSlug('otica_sao_jose').valido).toBe(false);
    expect(validarSlug('otica sao jose').valido).toBe(false);
    expect(validarSlug('-otica').valido).toBe(false);
    expect(validarSlug('otica-').valido).toBe(false);
    expect(validarSlug('otica_sao_jose').motivo).toBe('invalido');
  });

  it('deve rejeitar palavras reservadas com motivo reservado', () => {
    const res = validarSlug('admin');
    expect(res.valido).toBe(false);
    expect(res.ok).toBe(false);
    expect(res.motivo).toBe('reservado');
    expect(res.erro).toMatch(/reservado/i);
  });

  it('deve rejeitar palavras ofensivas com motivo ofensivo', () => {
    const res = validarSlug('puta');
    expect(res.valido).toBe(false);
    expect(res.ok).toBe(false);
    expect(res.motivo).toBe('ofensivo');
    expect(res.erro).toMatch(/ofensivo/i);
  });

  it('deve rejeitar ofensivas com variacoes leet e hifens intercalados', () => {
    const res1 = validarSlug('put4');
    expect(res1.valido).toBe(false);
    expect(res1.motivo).toBe('ofensivo');

    const res2 = validarSlug('p-u-t-a');
    expect(res2.valido).toBe(false);
    expect(res2.motivo).toBe('ofensivo');

    const res3 = validarSlug('b-0-s-t-a');
    expect(res3.valido).toBe(false);
    expect(res3.motivo).toBe('ofensivo');

    const res4 = validarSlug('c-a-r-a-l-h-o');
    expect(res4.valido).toBe(false);
    expect(res4.motivo).toBe('ofensivo');
  });

  // Lista com pelo menos 25 slugs ofensivos que PODEM e DEVEM ser bloqueados
  const slugsOfensivos = [
    'puta',
    'put4',
    'p-u-t-a',
    'otica-puta',
    'bosta',
    'b0st4',
    'merda',
    'm3rd4',
    'caralho',
    'c-a-r-a-l-h-o',
    'c4r4lh0',
    'arrombado',
    '4rr0mb4d0',
    'babaca',
    'b4b4c4',
    'boiola',
    'b010l4',
    'buceta',
    'bucet4',
    'b-u-c-e-t-a',
    'cacete',
    'c4c3t3',
    'viado',
    'v14d0',
    'v-i-a-d-o',
    'escroto',
    'escrot0',
    'vadia',
    'v4d14',
    'otario',
    '0t4r10',
    'punheta',
    'cocaina',
    'c0c41n4',
    'maconha',
    'heroina',
    'nazista',
    'nazismo',
    'estupro',
    'pedofilia',
  ];

  it('deve bloquear todos os 25+ slugs ofensivos de teste', () => {
    expect(slugsOfensivos.length).toBeGreaterThanOrEqual(25);
    for (const slug of slugsOfensivos) {
      const res = validarSlug(slug);
      expect(res.valido, `esperava que '${slug}' fosse bloqueado`).toBe(false);
      expect(res.motivo, `esperava que '${slug}' tivesse motivo ofensivo`).toBe('ofensivo');
    }
  });

  // Lista com pelo menos 25 slugs legítimos do dia a dia de óticas que NÃO podem ser bloqueados
  const slugsLegitimos = [
    'otica-classe',
    'passos',
    'cassino-otica',
    'otica-visao',
    'otica-central',
    'otica-luz',
    'otica-progresso',
    'otica-pop',
    'otica-prime',
    'otica-estilo',
    'foco-otica',
    'lentes-passos',
    'bela-vista',
    'visao-perfeita',
    'otica-moderna',
    'otica-cristal',
    'ver-bem-otica',
    'otica-avenida',
    'otica-popular',
    'otica-brasil',
    'otica-sol',
    'lentes-e-armacoes',
    'otica-premium',
    'centro-oftalmico',
    'otica-santa-luzia',
    'otica-sao-paulo',
    'otica-master',
    'otica-ouro',
    'otica-elegance',
  ];

  it('deve aceitar todos os 25+ slugs legitimos de teste sem falsos positivos', () => {
    expect(slugsLegitimos.length).toBeGreaterThanOrEqual(25);
    for (const slug of slugsLegitimos) {
      const res = validarSlug(slug);
      expect(res.valido, `esperava que '${slug}' fosse valido, erro: ${res.erro}`).toBe(true);
      expect(res.motivo).toBeUndefined();
    }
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

  it('deve mapear subdominios das superficies dedicadas em producao e local', () => {
    const casos = [
      ['empresas', '/empresas'],
      ['docs', '/docs'],
      ['console', '/console'],
      ['embed', '/embed'],
      ['interno', '/interno'],
      ['api', '/api/v1'],
    ] as const;

    for (const [subdominio, prefixo] of casos) {
      expect(hostParaRota(`${subdominio}.provotica.com.br`)).toEqual({
        tipo: subdominio,
        prefixo,
      });
      expect(hostParaRota(`${subdominio}.provotica.com.br:443`)).toEqual({
        tipo: subdominio,
        prefixo,
      });
      expect(hostParaRota(`${subdominio}.localhost:3000`)).toEqual({
        tipo: subdominio,
        prefixo,
      });
    }
  });

  it('deve tratar outros subdominios reservados como app', () => {
    expect(hostParaRota('admin.provotica.com.br')).toEqual({ tipo: 'app' });
    expect(hostParaRota('billing.localhost:3000')).toEqual({ tipo: 'app' });
  });

  it('deve retornar desconhecido para hosts invalidos ou vazios', () => {
    expect(hostParaRota(undefined)).toEqual({ tipo: 'desconhecido' });
    expect(hostParaRota('')).toEqual({ tipo: 'desconhecido' });
    expect(hostParaRota('outrodominio.com.br')).toEqual({ tipo: 'desconhecido' });
    expect(hostParaRota('a.b.provotica.com.br')).toEqual({ tipo: 'desconhecido' });
  });
});
