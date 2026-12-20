import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { EstadoOnboarding } from '@provotica/shared';

const UUID_LOJA = '11111111-1111-4111-8111-111111111111';

const mocks = vi.hoisted(() => ({
  pathname: '/painel/onboarding',
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
  sessao: {
    usuario: {
      id: 'lojista-1',
      email: 'ana@otica.com',
      name: 'Ana',
      emailVerified: true,
    },
  },
  loja: {
    id: '11111111-1111-4111-8111-111111111111',
    slug: 'oticaexemplo',
    nome: 'Ótica Exemplo',
    plano: 'vitrine',
    whatsapp: '5511999991111',
  },
  onboarding: {
    passoAtual: 1,
    concluidos: [],
    publicadaEm: null,
    adiadoEm: null,
  } as EstadoOnboarding,
  configuracoes: {
    lojaId: '11111111-1111-4111-8111-111111111111',
    corPrincipal: '#0028FD',
    layout: 'classico',
    logoChave: null,
    freteTexto: null,
    freteAtivo: false,
    freteRegiao: null,
    mostrarPreco: true,
    mostrarDesconto: true,
    mensagemQueroEste: 'Olá! Tenho interesse neste modelo.',
  },
  assinaturaStatus: 'aguardando_pagamento' as string,
}));

vi.mock('next/font/google', () => ({
  Exo_2: () => ({ style: { fontFamily: 'Exo' } }),
  Inter: () => ({ style: { fontFamily: 'Inter' } }),
}));

vi.mock('next/navigation', () => ({
  redirect: mocks.redirect,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => mocks.pathname,
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-pathname': mocks.pathname }),
}));

vi.mock('@/lib/sessao', () => ({
  exigirSessao: async () => mocks.sessao,
  obterSessao: async () => mocks.sessao,
}));

vi.mock('@/lib/loja-da-sessao', () => ({
  resolverLojaAtivaDoUsuario: async () => mocks.loja,
}));

vi.mock('@/lib/billing', () => ({
  obterAcessoDaLoja: async () => ({ acesso: mocks.assinaturaStatus }),
  obterDependenciasBilling: () => ({
    agora: () => new Date('2026-12-20T12:00:00Z'),
    repo: {
      assinaturaDaLoja: async () => ({
        status: mocks.assinaturaStatus,
        planoId: 'vitrine',
      }),
    },
  }),
}));

vi.mock('@/lib/gerar-3d', () => ({
  gerar3dHabilitado: () => true,
}));

vi.mock('@provotica/db', () => ({
  lojasDoUsuario: async () => [mocks.loja],
  obterConfiguracoes: async () => mocks.configuracoes,
  obterOnboarding: async () => mocks.onboarding,
}));

import OnboardingPage from '@/app/(painel)/painel/onboarding/page';
import PainelLayout from '@/app/(painel)/painel/layout';
import { PrimeirosPassos } from '@/app/(painel)/painel/primeiros-passos';
import { primeirosPassos } from '@provotica/shared';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.pathname = '/painel/onboarding';
  mocks.sessao = {
    usuario: {
      id: 'lojista-1',
      email: 'ana@otica.com',
      name: 'Ana',
      emailVerified: true,
    },
  };
  mocks.onboarding = {
    passoAtual: 1,
    concluidos: [],
    publicadaEm: null,
    adiadoEm: null,
  };
  mocks.assinaturaStatus = 'aguardando_pagamento';
});

describe('Página /painel/onboarding', () => {
  it('renderiza cabeçalho com nome da Loja, Fazer depois, Passo 2 de 4 e os 4 passos quando e-mail já está verificado', async () => {
    const html = renderToStaticMarkup(await OnboardingPage());

    expect(html).toContain('Ótica Exemplo');
    expect(html).toContain('Fazer depois');
    expect(html).toContain('Vamos colocar sua loja no ar');
    expect(html).toContain('Passo 2 de 4');
    expect(html).toContain('1 passo concluído');
    expect(html).toContain('Confirmar o e-mail');
    expect(html).toContain('Escolher o endereço da loja');
    expect(html).toContain('Layout, cores e WhatsApp');
    expect(html).toContain('Publicar a loja');
    expect(html).toContain('.provotica.com.br');
    expect(html).toContain('Você pode trocar o endereço depois em Endereço da loja, no painel.');
    expect(html).toContain('Voltar');
    expect(html).toContain('Continuar');
  });

  it('retoma no Passo 3 de 4 preservando etapas concluídas após "Fazer depois"', async () => {
    mocks.onboarding = {
      passoAtual: 3,
      concluidos: ['email', 'endereco'],
      publicadaEm: null,
      adiadoEm: '2026-12-20T10:00:00.000Z',
    };

    const html = renderToStaticMarkup(await OnboardingPage());

    expect(html).toContain('Passo 3 de 4');
    expect(html).toContain('2 passos concluídos');
    expect(html).toContain('10 layouts para escolher');
    expect(html).toContain('WhatsApp');
    expect(html).toContain('Cor principal');
  });

  it('renderiza o Passo 4 de 4 com ação de publicar a Loja', async () => {
    mocks.onboarding = {
      passoAtual: 4,
      concluidos: ['email', 'endereco', 'aparencia'],
      publicadaEm: null,
      adiadoEm: null,
    };

    const html = renderToStaticMarkup(await OnboardingPage());

    expect(html).toContain('Passo 4 de 4');
    expect(html).toContain('3 passos concluídos');
    expect(html).toContain('Publicar a loja');
    expect(html).toContain('oticaexemplo.provotica.com.br');
  });
});

describe('Integração com PainelLayout e PrimeirosPassos', () => {
  it('PainelLayout permite acessar /painel/onboarding mesmo aguardando pagamento', async () => {
    mocks.pathname = '/painel/onboarding';
    mocks.assinaturaStatus = 'aguardando_pagamento';

    const html = renderToStaticMarkup(
      await PainelLayout({
        children: React.createElement('div', null, 'Conteúdo onboarding'),
      }),
    );

    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(html).toContain('Conteúdo onboarding');
  });

  it('PrimeirosPassos oferece link direto para /painel/onboarding', () => {
    const resultado = primeirosPassos({
      planoAtivo: true,
      gerar3d: true,
      cadastros: [],
    });

    const html = renderToStaticMarkup(
      React.createElement(PrimeirosPassos, { resultado }),
    );

    expect(html).toContain('/painel/onboarding');
  });
});
