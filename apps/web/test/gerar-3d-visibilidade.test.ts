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
import { elegivelReembolso, TEXTO_POLITICA_REEMBOLSO } from '@provotica/billing';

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
    expect(renderToStaticMarkup(React.createElement(Pagina))).not.toMatch(/10 créditos|1 crédito por armação|créditos a partir de|créditos de 3D|comprar créditos|o 3D é cobrado/i);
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

it.each(['nao', 'sim'])('exibe as condições históricas de reembolso com flag %s', (flag) => {
  vi.stubEnv('GERAR_3D_HABILITADO', flag);
  for (const Pagina of [Termos, Reembolso, Duvidas, Precos]) {
    const html = renderToStaticMarkup(React.createElement(Pagina));
    expect(html).toMatch(/créditos? comprados?/i);
    expect(html).toMatch(/créditos de boas-vindas/i);
  }
  const reembolso = renderToStaticMarkup(React.createElement(Reembolso));
  expect(reembolso).toContain('pacotes avulsos já pagos');
  expect(reembolso).toContain('falha técnica no sistema que tenha impedido');
  expect(reembolso).toContain(TEXTO_POLITICA_REEMBOLSO);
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

it.each([
  { historico: 'só boas-vindas', comprou: false, consumiu: 0, elegivel: true },
  { historico: 'pacote anterior sem consumo', comprou: true, consumiu: 0, elegivel: true },
  { historico: 'pacote anterior consumido', comprou: true, consumiu: 1, elegivel: false },
])('mantém a política e a ação de reembolso para $historico', ({ comprou, consumiu, elegivel }) => {
  const { elegivel: reembolsoElegivel } = elegivelReembolso({
    primeiraCobrancaPagaEm: '2026-12-01T12:00:00Z',
    agora: '2026-12-05T12:00:00Z',
    creditosCompradosConsumidos: consumiu,
  });
  const plano = (gerar3d: boolean) => renderToStaticMarkup(React.createElement(PlanoCliente, {
    assinatura: { id: 'a', status: 'ativa', planoId: 'vitrine', formaPagamento: 'pix' },
    planoId: 'vitrine', status: 'ativa', acesso: 'liberado', proximaCobrancaEm: null,
    saldo: { boasVindas: 10, pack: 1, total: 11 },
    cobrancas: comprou ? [{ id: 'compra-anterior', tipo: 'pack', status: 'paga', valorCentavos: 990, criadaEm: '2026-12-05' }] : [],
    pedidosReembolso: [], extrato: [], urlReembolso: '/reembolso',
    reembolsoElegivel, textoPoliticaReembolso: TEXTO_POLITICA_REEMBOLSO, ehModoTeste: false, gerar3d,
  }));
  const desligado = plano(false);
  expect(desligado.includes('Compra avulsa')).toBe(comprou);
  expect(desligado).toContain(TEXTO_POLITICA_REEMBOLSO);
  expect(desligado.includes('>Pedir reembolso<')).toBe(elegivel);
  expect(plano(true).includes('>Pedir reembolso<')).toBe(elegivel);
  expect(desligado).not.toContain('Comprar pacote com Pix');
  expect(desligado).not.toContain('Saldo:');
  expect(plano(true)).toContain('Comprar pacote com Pix');
});

const assistente = (gerar3d: boolean, descricao: string | null, status: 'fotos_ok' | 'gerando' = 'fotos_ok') => renderToStaticMarkup(React.createElement(Assistente, {
    gerar3d, saldo: 4, urlLoja: 'https://loja.exemplo.test',
    inicial: {
      id: 'armacao', status, marca: 'Exemplo', modelo: 'Solar', descricao,
      material: 'acetato', precoCentavos: null, frenteMm: 52, ponteMm: 18, hasteMm: 140,
      corArmacao: null, corLente: null, geracaoErro: null, glbUrl: null, extras: [],
      capturas: POSICOES_FOTO.map((posicao) => ({ posicao, url: `https://fotos.exemplo.test/${posicao}.jpg`, urlTratada: null })),
    },
  }));

it('oferece descrição manual e publicação direta no assistente com a flag desligada', () => {
  expect(assistente(false, null)).toContain('Escreva a descrição para o catálogo');
  expect(assistente(false, null)).not.toContain('Refazer com a IA');
  expect(assistente(false, 'Descrição da loja.')).toContain('Publicar na loja');
  expect(assistente(false, 'Descrição da loja.')).not.toContain('créditos');
  expect(assistente(true, 'Descrição da loja.')).toContain('Gerar 3D (1 crédito)');
});

it.each([false, true])('mostra a pendência de geração e de cobrança ao reabrir o assistente, flag %s', (flag) => {
  const html = assistente(flag, 'Descrição', 'gerando');
  expect(html).toContain('Confirmação pendente');
  expect(html).toContain('a cobrança do crédito');
  expect(html).not.toContain('Seu crédito não foi cobrado');
  expect(html).not.toContain('Gerar 3D (1 crédito)');
});
