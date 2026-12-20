import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const UUID_LOJA_1 = '11111111-1111-4111-8111-111111111111';
const UUID_LOJA_2 = '22222222-2222-4222-8222-222222222222';

const mocks = vi.hoisted(() => ({
  lojasDoUsuario: vi.fn(),
  lojaAtiva: vi.fn(),
  contarProdutos: vi.fn(),
  saldoDaLoja: vi.fn(),
  obterAcessoDaLoja: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock('@/lib/sessao', () => ({
  exigirSessao: async () => ({ usuario: { id: 'lojista-1', email: 'ana@otica.com', name: 'Ana' } }),
}));

vi.mock('@/lib/loja-da-sessao', () => ({
  resolverLojaAtivaDoUsuario: mocks.lojaAtiva,
}));

vi.mock('@/lib/billing', () => ({
  obterAcessoDaLoja: mocks.obterAcessoDaLoja,
}));

vi.mock('@provotica/db', () => ({
  lojasDoUsuario: mocks.lojasDoUsuario,
  contarProdutos: mocks.contarProdutos,
  saldoDaLoja: mocks.saldoDaLoja,
}));

import LojasPage from '@/app/(painel)/painel/lojas/page';

beforeEach(() => {
  vi.clearAllMocks();
  const loja1 = { id: UUID_LOJA_1, slug: 'oticaexemplo', nome: 'Ótica Exemplo', plano: 'vitrine', whatsapp: '5511999991111' };
  const loja2 = { id: UUID_LOJA_2, slug: 'oticajardins', nome: 'Ótica Jardins', plano: 'vitrine', whatsapp: '5511999992222' };
  mocks.lojasDoUsuario.mockResolvedValue([loja1, loja2]);
  mocks.lojaAtiva.mockResolvedValue(loja1);
  mocks.contarProdutos.mockImplementation(async (id: string) => (id === UUID_LOJA_1 ? 12 : 4));
  mocks.saldoDaLoja.mockImplementation(async (id: string) => ({
    boasVindas: id === UUID_LOJA_1 ? 10 : 10,
    pack: 0,
    total: 10,
  }));
  mocks.obterAcessoDaLoja.mockResolvedValue({ acesso: 'liberado', assinatura: { status: 'ativa', planoId: 'vitrine' } });
});

describe('Página /painel/lojas (Minhas lojas)', () => {
  it('renderiza todas as Lojas do Lojista com badges, contadores, ações e resumo de 10% de desconto', async () => {
    const html = renderToStaticMarkup(await LojasPage());

    expect(html).toContain('Minhas lojas');
    expect(html).toContain('Gerencie várias lojas com uma cobrança única.');
    expect(html).toContain('Ótica Exemplo');
    expect(html).toContain('Ótica Jardins');
    expect(html).toContain('oticaexemplo');
    expect(html).toContain('oticajardins');
    expect(html).toContain('Loja atual');
    expect(html).toContain('No ar');
    expect(html).toContain('armações');
    expect(html).toContain('créditos');
    expect(html).toContain('Abrir painel');
    expect(html).toContain('Ver loja');
    expect(html).toContain('Adicionar loja');
    expect(html).toContain('10 créditos de boas-vindas');
    expect(html).toContain('Mais lojas, menos por loja');
    expect(html).toContain('10% de desconto');
    expect(html).toContain('233,82');
    expect(html).toContain('2.338,20');
    expect(html).toContain('/painel/plano-e-cobranca');
  });
});
