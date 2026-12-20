import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import type { EstadoOnboarding } from '@provotica/shared';

const UUID_LOJA_1 = '11111111-1111-4111-8111-111111111111';
const UUID_LOJA_2 = '22222222-2222-4222-8222-222222222222';

const LOJA_1 = {
  id: UUID_LOJA_1,
  slug: 'oticaexemplo',
  nome: 'Ótica Exemplo',
  plano: 'vitrine',
  whatsapp: '5511999991111',
};

const LOJA_2 = {
  id: UUID_LOJA_2,
  slug: 'oticajardins',
  nome: 'Ótica Jardins',
  plano: 'vitrine',
  whatsapp: '5511999992222',
};

const mocks = vi.hoisted(() => ({
  cookieLojaAtiva: null as string | null,
  acesso: 'liberado',
  sessaoAtual: {
    usuario: {
      id: 'lojista-1',
      email: 'ana@otica.com',
      name: 'Ana',
      emailVerified: false,
    },
  } as any,
  estadosPorLoja: new Map<string, EstadoOnboarding>(),
  slugsPorLoja: new Map<string, string>(),
  whatsappsPorLoja: new Map<string, string>(),
  configsPorLoja: new Map<string, { layout: string; corPrincipal: string }>(),
  slugStatus: vi.fn(),
  trocarSlug: vi.fn(),
  salvarConfiguracoes: vi.fn(),
  atualizarWhatsappLoja: vi.fn(),
  obterOnboarding: vi.fn(),
  salvarOnboarding: vi.fn(),
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === 'provotica_loja_ativa' && mocks.cookieLojaAtiva
        ? { name, value: mocks.cookieLojaAtiva }
        : undefined,
  }),
}));

vi.mock('@/lib/sessao', () => ({
  obterSessao: async () => mocks.sessaoAtual,
  exigirSessao: async () => mocks.sessaoAtual,
}));

vi.mock('@/lib/billing', () => ({
  obterAcessoDaLoja: async () => ({ acesso: mocks.acesso }),
}));

vi.mock('@provotica/db', () => ({
  ErroLoja: class ErroLoja extends Error {},
  lojaDoUsuario: async () => ({
    ...LOJA_1,
    slug: mocks.slugsPorLoja.get(UUID_LOJA_1) ?? LOJA_1.slug,
    whatsapp: mocks.whatsappsPorLoja.get(UUID_LOJA_1) ?? LOJA_1.whatsapp,
  }),
  lojaDoUsuarioPorId: async (_userId: string, lojaId: string) => {
    if (lojaId === UUID_LOJA_1) {
      return {
        ...LOJA_1,
        slug: mocks.slugsPorLoja.get(UUID_LOJA_1) ?? LOJA_1.slug,
        whatsapp: mocks.whatsappsPorLoja.get(UUID_LOJA_1) ?? LOJA_1.whatsapp,
      };
    }
    if (lojaId === UUID_LOJA_2) {
      return {
        ...LOJA_2,
        slug: mocks.slugsPorLoja.get(UUID_LOJA_2) ?? LOJA_2.slug,
        whatsapp: mocks.whatsappsPorLoja.get(UUID_LOJA_2) ?? LOJA_2.whatsapp,
      };
    }
    return null;
  },
  slugStatus: mocks.slugStatus,
  trocarSlug: mocks.trocarSlug,
  obterConfiguracoes: async (lojaId: string) => {
    const cfg = mocks.configsPorLoja.get(lojaId) ?? {
      layout: 'classico',
      corPrincipal: '#0028FD',
    };
    return {
      lojaId,
      layout: cfg.layout,
      corPrincipal: cfg.corPrincipal,
      logoChave: null,
      freteTexto: null,
      freteAtivo: false,
      freteRegiao: null,
      mostrarPreco: true,
      mostrarDesconto: true,
      mensagemQueroEste: 'Olá! Tenho interesse neste modelo.',
    };
  },
  salvarConfiguracoes: mocks.salvarConfiguracoes,
  atualizarWhatsappLoja: mocks.atualizarWhatsappLoja,
  obterOnboarding: mocks.obterOnboarding,
  salvarOnboarding: mocks.salvarOnboarding,
}));

import { GET, PATCH } from '@/app/api/onboarding/route';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.cookieLojaAtiva = null;
  mocks.acesso = 'liberado';
  mocks.sessaoAtual = {
    usuario: {
      id: 'lojista-1',
      email: 'ana@otica.com',
      name: 'Ana',
      emailVerified: false,
    },
  };
  mocks.estadosPorLoja.clear();
  mocks.slugsPorLoja.clear();
  mocks.whatsappsPorLoja.clear();
  mocks.configsPorLoja.clear();

  mocks.slugStatus.mockResolvedValue('livre');
  mocks.trocarSlug.mockImplementation(async ({ lojaId, novoSlug }: { lojaId: string; novoSlug: string }) => {
    mocks.slugsPorLoja.set(lojaId, novoSlug);
    return novoSlug;
  });
  mocks.salvarConfiguracoes.mockImplementation(
    async (lojaId: string, dados: { layout?: string; corPrincipal?: string }) => {
      const atual = mocks.configsPorLoja.get(lojaId) ?? {
        layout: 'classico',
        corPrincipal: '#0028FD',
      };
      const proximo = {
        layout: dados.layout ?? atual.layout,
        corPrincipal: dados.corPrincipal ?? atual.corPrincipal,
      };
      mocks.configsPorLoja.set(lojaId, proximo);
      return { lojaId, ...proximo, chavesRemovidas: [] };
    },
  );
  mocks.atualizarWhatsappLoja.mockImplementation(async (lojaId: string, whatsapp: string) => {
    mocks.whatsappsPorLoja.set(lojaId, whatsapp);
    return whatsapp;
  });
  mocks.obterOnboarding.mockImplementation(async (lojaId: string) => {
    return (
      mocks.estadosPorLoja.get(lojaId) ?? {
        passoAtual: 1,
        concluidos: [],
        publicadaEm: null,
        adiadoEm: null,
      }
    );
  });
  mocks.salvarOnboarding.mockImplementation(async (lojaId: string, estado: EstadoOnboarding) => {
    mocks.estadosPorLoja.set(lojaId, estado);
    return estado;
  });
});

function patchOnboarding(payload: Record<string, unknown>) {
  return PATCH(
    new NextRequest('http://app.localhost:3000/api/onboarding', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  );
}

describe('API /api/onboarding', () => {
  it('retorna 401 quando não há sessão autenticada', async () => {
    mocks.sessaoAtual = null;
    const resGet = await GET();
    expect(resGet.status).toBe(401);

    const resPatch = await patchOnboarding({ acao: 'confirmar_email' });
    expect(resPatch.status).toBe(401);
  });

  it('percorre e persiste as 4 etapas até publicar a Loja ativa', async () => {
    // Passo 1: Confirmar e-mail
    mocks.sessaoAtual.usuario.emailVerified = true;
    const p1 = await patchOnboarding({ acao: 'confirmar_email' });
    expect(p1.status).toBe(200);
    const b1 = await p1.json();
    expect(b1.onboarding.concluidos).toEqual(['email']);
    expect(b1.progresso.rotuloPasso).toBe('Passo 2 de 4');

    // Passo 2: Escolher novo endereço disponível
    const p2 = await patchOnboarding({ acao: 'salvar_endereco', slug: 'otica-nova' });
    expect(p2.status).toBe(200);
    const b2 = await p2.json();
    expect(mocks.trocarSlug).toHaveBeenCalledWith({
      userId: 'lojista-1',
      lojaId: UUID_LOJA_1,
      novoSlug: 'otica-nova',
    });
    expect(b2.loja.slug).toBe('otica-nova');
    expect(b2.onboarding.concluidos).toEqual(['email', 'endereco']);
    expect(b2.progresso.rotuloPasso).toBe('Passo 3 de 4');

    // Passo 3: Layout, cores e WhatsApp
    const p3 = await patchOnboarding({
      acao: 'salvar_aparencia',
      layout: 'moderno',
      corPrincipal: '#0B6E5B',
      whatsapp: '(11) 98888-7777',
    });
    expect(p3.status).toBe(200);
    const b3 = await p3.json();
    expect(mocks.salvarConfiguracoes).toHaveBeenCalledWith(UUID_LOJA_1, {
      layout: 'moderno',
      corPrincipal: '#0B6E5B',
    });
    expect(mocks.atualizarWhatsappLoja).toHaveBeenCalledWith(UUID_LOJA_1, '11988887777');
    expect(b3.onboarding.concluidos).toEqual(['email', 'endereco', 'aparencia']);
    expect(b3.progresso.rotuloPasso).toBe('Passo 4 de 4');

    // Passo 4: Publicar a loja
    const p4 = await patchOnboarding({ acao: 'publicar' });
    expect(p4.status).toBe(200);
    const b4 = await p4.json();
    expect(b4.onboarding.concluidos).toEqual(['email', 'endereco', 'aparencia', 'publicar']);
    expect(b4.onboarding.publicadaEm).toBeTruthy();
    expect(b4.progresso.completo).toBe(true);
  });

  it('não aceita confirmar o e-mail nem publicar sem as condições reais', async () => {
    expect((await patchOnboarding({ acao: 'confirmar_email' })).status).toBe(409);
    expect((await patchOnboarding({ acao: 'publicar' })).status).toBe(409);
    expect(mocks.salvarOnboarding).not.toHaveBeenCalled();

    mocks.sessaoAtual.usuario.emailVerified = true;
    await patchOnboarding({ acao: 'salvar_endereco', slug: 'oticaexemplo' });
    await patchOnboarding({ acao: 'salvar_aparencia', layout: 'moderno', corPrincipal: '#0B6E5B', whatsapp: '11988887777' });
    mocks.acesso = 'aguardando_pagamento';
    expect((await patchOnboarding({ acao: 'publicar' })).status).toBe(402);
  });

  it('rejeita slugs reservados (PALAVRAS_RESERVADAS) e slugs ocupados no Passo 2', async () => {
    for (const reservado of ['admin', 'empresas', 'console', 'docs', 'embed', 'interno', 'api']) {
      const res = await patchOnboarding({ acao: 'salvar_endereco', slug: reservado });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.erro).toBeTruthy();
    }
    expect(mocks.trocarSlug).not.toHaveBeenCalled();

    mocks.slugStatus.mockResolvedValueOnce('ocupado');
    const resOcupado = await patchOnboarding({ acao: 'salvar_endereco', slug: 'otica-ocupada' });
    expect(resOcupado.status).toBe(400);
    expect(mocks.trocarSlug).not.toHaveBeenCalled();
  });

  it('permite manter o próprio slug atual da Loja no Passo 2 sem erro de ocupado', async () => {
    mocks.slugStatus.mockResolvedValue('ocupado');
    const res = await patchOnboarding({ acao: 'salvar_endereco', slug: 'oticaexemplo' });
    expect(res.status).toBe(200);
    expect(mocks.trocarSlug).not.toHaveBeenCalled();
    const body = await res.json();
    expect(body.onboarding.concluidos).toContain('endereco');
  });

  it('preserva o progresso isolado por Loja ativa quando o Lojista usa "Fazer depois" e troca de Loja', async () => {
    // Avança Loja 1 até o Passo 3 e clica "Fazer depois"
    mocks.sessaoAtual.usuario.emailVerified = true;
    await patchOnboarding({ acao: 'confirmar_email' });
    await patchOnboarding({ acao: 'salvar_endereco', slug: 'oticaexemplo' });
    const resDepois = await patchOnboarding({ acao: 'fazer_depois' });
    expect(resDepois.status).toBe(200);
    const bodyDepois = await resDepois.json();
    expect(bodyDepois.onboarding.adiadoEm).toBeTruthy();
    expect(bodyDepois.onboarding.concluidos).toEqual(['email', 'endereco']);
    expect(bodyDepois.onboarding.passoAtual).toBe(3);

    // Troca para Loja 2: progresso da Loja 2 começa do zero
    mocks.cookieLojaAtiva = UUID_LOJA_2;
    mocks.sessaoAtual.usuario.emailVerified = false;
    const resLoja2 = await GET();
    const bodyLoja2 = await resLoja2.json();
    expect(bodyLoja2.loja.id).toBe(UUID_LOJA_2);
    expect(bodyLoja2.onboarding.concluidos).toEqual([]);
    expect(bodyLoja2.progresso.rotuloPasso).toBe('Passo 1 de 4');

    // Volta para Loja 1: progresso preservado no Passo 3
    mocks.cookieLojaAtiva = UUID_LOJA_1;
    const resLoja1 = await GET();
    const bodyLoja1 = await resLoja1.json();
    expect(bodyLoja1.loja.id).toBe(UUID_LOJA_1);
    expect(bodyLoja1.onboarding.concluidos).toEqual(['email', 'endereco']);
    expect(bodyLoja1.progresso.rotuloPasso).toBe('Passo 3 de 4');
  });
});
