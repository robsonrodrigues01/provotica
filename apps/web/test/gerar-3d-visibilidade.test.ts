import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import Inicio from '@/app/(marketing)/page';
import Precos from '@/app/(marketing)/precos/page';
import Lojistas from '@/app/(marketing)/lojistas/page';
import ComoFunciona from '@/app/(marketing)/como-funciona/page';
import Duvidas from '@/app/(marketing)/duvidas/page';
import Cadastro from '@/app/(painel)/cadastro/page';
import Entrar from '@/app/(painel)/entrar/page';
import Termos from '@/app/(marketing)/termos/page';
import Reembolso from '@/app/(marketing)/reembolso/page';
import { Assistente } from '@/app/(painel)/painel/armacoes/[id]/assistente';
import { ContratarCliente } from '@/app/(painel)/painel/contratar/contratar-cliente';
import { IndicadoresCliente } from '@/app/(painel)/painel/indicadores/indicadores-cliente';
import { PlanoCliente } from '@/app/(painel)/painel/plano-e-cobranca/plano-cliente';
import { POSICOES_FOTO } from '@provotica/shared';
import { TEXTO_POLITICA_REEMBOLSO } from '@provotica/billing';

vi.mock('next/font/google', () => ({
  Exo_2: () => ({ style: { fontFamily: 'sans-serif' } }),
  Inter: () => ({ style: { fontFamily: 'sans-serif' } }),
}));

vi.mock('@/app/(painel)/cadastro/formulario-cadastro', () => ({ FormularioCadastro: () => null }));
vi.mock('@/app/(painel)/entrar/formulario-entrar', () => ({ FormularioEntrar: () => null }));

vi.mock('next/navigation', () => ({ useRouter: () => ({}) }));

afterEach(() => vi.unstubAllEnvs());

it.each([Inicio, Precos, Lojistas, ComoFunciona, Duvidas, Cadastro, Entrar])(
  'oculta anúncios de créditos de 3D em %s e os mantém com a flag ligada',
  (Pagina) => {
    vi.stubEnv('GERAR_3D_HABILITADO', 'nao');
    expect(renderToStaticMarkup(React.createElement(Pagina))).not.toMatch(/(?<!cartão de )\bcréditos?\b/i);
    vi.stubEnv('GERAR_3D_HABILITADO', 'sim');
    expect(renderToStaticMarkup(React.createElement(Pagina))).toMatch(/créditos?/i);
  },
);

it('mantém a tabela de preços e a assinatura com a flag desligada', () => {
  vi.stubEnv('GERAR_3D_HABILITADO', 'nao');
  const html = renderToStaticMarkup(React.createElement(Precos));
  expect(html).toContain('Plano Vitrine');
  expect(html).toContain('Quanto fica por quantidade de lojas');
  expect(html).toContain('Cobrança por Pix ou cartão');
});

it('oculta as condições explícitas sobre créditos nas páginas legais e mantém os prazos e meios de pagamento', () => {
  vi.stubEnv('GERAR_3D_HABILITADO', 'nao');
  const termos = renderToStaticMarkup(React.createElement(Termos));
  const reembolso = renderToStaticMarkup(React.createElement(Reembolso));
  expect(termos).not.toContain('Créditos de 3D');
  expect(termos).toContain('Cartão de crédito');
  expect(reembolso).not.toContain('Créditos comprados');
  expect(reembolso).toContain('7 (sete) dias corridos');

  vi.stubEnv('GERAR_3D_HABILITADO', 'sim');
  expect(renderToStaticMarkup(React.createElement(Termos))).toContain('Créditos de 3D');
  expect(renderToStaticMarkup(React.createElement(Reembolso))).toContain(TEXTO_POLITICA_REEMBOLSO);
});

it('mantém a compra da assinatura e as métricas do plano com a flag desligada', () => {
  const contratar = (mostrarCreditos: boolean) => renderToStaticMarkup(React.createElement(ContratarCliente, {
    planoInicialId: 'vitrine', cobrancaInicial: null, ehModoTeste: false, nomeLoja: 'Ótica Exemplo', mostrarCreditos,
  }));
  const indicadores = (mostrarCreditos: boolean) => renderToStaticMarkup(React.createElement(IndicadoresCliente, {
    dados: {
      dias: 7, de: '2026-11-29', ate: '2026-12-05',
      totais: { visitas: 10, modelosVistos: 3, provasCamera: 1, provasFoto: 0, cliquesQueroEste: 1, favoritos: 0, compartilhamentos: 0, conversao: 0.1 },
      serie: [], ranking: [], semVisita: [], buscasSemResultado: [], uso: { produtos: 3, saldoCreditos: 10 },
    },
    slugLoja: 'exemplo', nomePlano: 'Vitrine', limiteArmacoes: null, mostrarCreditos,
  }));
  expect(contratar(false)).not.toContain('créditos de 3D');
  expect(contratar(false)).toContain('Cartão de crédito');
  expect(contratar(true)).toContain('créditos de 3D');
  expect(indicadores(false)).not.toContain('Saldo de créditos de 3D');
  expect(indicadores(false)).toContain('Uso do plano');
  expect(indicadores(true)).toContain('Saldo de créditos de 3D');
});

it('mantém o histórico financeiro e oculta a compra de créditos e o saldo no painel', () => {
  const plano = (gerar3d: boolean) => renderToStaticMarkup(React.createElement(PlanoCliente, {
    assinatura: { id: 'a', status: 'ativa', planoId: 'vitrine', formaPagamento: 'pix' },
    planoId: 'vitrine', status: 'ativa', acesso: 'liberado', proximaCobrancaEm: null,
    saldo: { boasVindas: 10, pack: 1, total: 11 },
    cobrancas: [{ id: 'compra-anterior', tipo: 'pack', status: 'paga', valorCentavos: 990, criadaEm: '2026-12-05' }],
    pedidosReembolso: [], extrato: [], urlReembolso: '/reembolso',
    reembolsoElegivel: false, textoPoliticaReembolso: TEXTO_POLITICA_REEMBOLSO, ehModoTeste: false, gerar3d,
  }));
  const desligado = plano(false);
  expect(desligado).toContain('Compra avulsa');
  expect(desligado).toContain('R$ 9,90');
  expect(desligado).not.toContain('Comprar pacote com Pix');
  expect(desligado).not.toContain('Saldo:');
  expect(plano(true)).toContain('Comprar pacote com Pix');
});

it('oferece descrição manual e publicação direta no assistente com a flag desligada', () => {
  const assistente = (gerar3d: boolean, descricao: string | null) => renderToStaticMarkup(React.createElement(Assistente, {
    gerar3d, saldo: 4, urlLoja: 'https://loja.exemplo.test',
    inicial: {
      id: 'armacao', status: 'fotos_ok', marca: 'Exemplo', modelo: 'Solar', descricao,
      material: 'acetato', precoCentavos: null, frenteMm: 52, ponteMm: 18, hasteMm: 140,
      corArmacao: null, corLente: null, geracaoErro: null, glbUrl: null, extras: [],
      capturas: POSICOES_FOTO.map((posicao) => ({ posicao, url: `https://fotos.exemplo.test/${posicao}.jpg`, urlTratada: null })),
    },
  }));
  expect(assistente(false, null)).toContain('Escreva a descrição para o catálogo');
  expect(assistente(false, null)).not.toContain('Refazer com a IA');
  expect(assistente(false, 'Descrição da loja.')).toContain('Publicar na loja');
  expect(assistente(false, 'Descrição da loja.')).not.toContain('créditos');
  expect(assistente(true, 'Descrição da loja.')).toContain('Gerar 3D (1 crédito)');
});
