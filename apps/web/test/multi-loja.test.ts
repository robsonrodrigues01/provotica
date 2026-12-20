import { describe, it, expect, vi, beforeEach } from 'vitest';

const UUID_LOJA_1 = '11111111-1111-4111-8111-111111111111';
const UUID_LOJA_2 = '22222222-2222-4222-8222-222222222222';
const UUID_LOJA_OUTRO = '99999999-9999-4999-8999-999999999999';

const LOJA_1 = {
  id: UUID_LOJA_1,
  slug: 'otica-centro',
  nome: 'Ótica Centro',
  plano: 'vitrine',
  whatsapp: '5511999991111',
};

const LOJA_2 = {
  id: UUID_LOJA_2,
  slug: 'otica-jardins',
  nome: 'Ótica Jardins',
  plano: 'vitrine',
  whatsapp: '5511999992222',
};

const mocks = vi.hoisted(() => ({
  cookieValue: null as string | null,
  sessaoAtual: { usuario: { id: 'lojista-1', email: 'lojista@otica.com', name: 'Ana' } } as any,
  lojaDoUsuario: vi.fn(),
  lojasDoUsuario: vi.fn(),
  lojaDoUsuarioPorId: vi.fn(),
  criarLoja: vi.fn(),
  slugStatus: vi.fn(),
  salvarAssinatura: vi.fn(),
  creditarLoja: vi.fn(),
  saldoDaLoja: vi.fn(),
  contarProdutos: vi.fn(),
  obterAcessoDaLoja: vi.fn(),
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === 'provotica_loja_ativa' && mocks.cookieValue
        ? { name, value: mocks.cookieValue }
        : undefined,
  }),
}));

vi.mock('@/lib/sessao', () => ({
  obterSessao: async () => mocks.sessaoAtual,
  exigirSessao: async () => mocks.sessaoAtual,
}));

vi.mock('@/lib/billing', () => ({
  obterAcessoDaLoja: mocks.obterAcessoDaLoja,
  obterDependenciasBilling: () => ({
    agora: () => new Date('2026-12-20T12:00:00Z'),
  }),
}));

vi.mock('@provotica/db', () => ({
  lojaDoUsuario: mocks.lojaDoUsuario,
  lojasDoUsuario: mocks.lojasDoUsuario,
  lojaDoUsuarioPorId: mocks.lojaDoUsuarioPorId,
  criarLoja: mocks.criarLoja,
  slugStatus: mocks.slugStatus,
  salvarAssinatura: mocks.salvarAssinatura,
  creditarLoja: mocks.creditarLoja,
  saldoDaLoja: mocks.saldoDaLoja,
  contarProdutos: mocks.contarProdutos,
}));

import { NextRequest } from 'next/server';
import {
  COOKIE_LOJA_ATIVA,
  lojaDaSessao,
  resolverLojaAtivaDoUsuario,
} from '@/lib/loja-da-sessao';
import { GET as getLojas, POST as postLojas } from '@/app/api/lojas/route';
import { POST as postLojaAtiva } from '@/app/api/lojas/ativa/route';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.cookieValue = null;
  mocks.sessaoAtual = { usuario: { id: 'lojista-1', email: 'lojista@otica.com', name: 'Ana' } };
  mocks.lojaDoUsuario.mockResolvedValue(LOJA_1);
  mocks.lojasDoUsuario.mockResolvedValue([LOJA_1, LOJA_2]);
  mocks.lojaDoUsuarioPorId.mockImplementation(async (userId: string, lojaId: string) => {
    if (userId !== 'lojista-1') return null;
    if (lojaId === UUID_LOJA_1) return LOJA_1;
    if (lojaId === UUID_LOJA_2) return LOJA_2;
    return null;
  });
  mocks.slugStatus.mockResolvedValue('livre');
  mocks.criarLoja.mockResolvedValue(UUID_LOJA_2);
  mocks.salvarAssinatura.mockResolvedValue({ status: 'ativa' });
  mocks.creditarLoja.mockResolvedValue(true);
  mocks.saldoDaLoja.mockResolvedValue({ boasVindas: 10, pack: 0, total: 10 });
  mocks.contarProdutos.mockResolvedValue(12);
  mocks.obterAcessoDaLoja.mockResolvedValue({
    acesso: 'liberado',
    assinatura: {
      planoId: 'vitrine',
      formaPagamento: 'pix',
      status: 'ativa',
      periodoInicio: new Date('2026-12-01T00:00:00Z'),
      periodoFim: new Date('2027-01-01T00:00:00Z'),
      proximaCobrancaEm: new Date('2027-01-01T00:00:00Z'),
    },
  });
});

describe('Seleção de Loja ativa na sessão (isolamento multi-loja)', () => {
  it('sem cookie de Loja ativa, retorna a primeira Loja do Lojista', async () => {
    const loja = await resolverLojaAtivaDoUsuario('lojista-1');
    expect(loja?.id).toBe(UUID_LOJA_1);
    expect(mocks.lojaDoUsuarioPorId).not.toHaveBeenCalled();
  });

  it('com cookie apontando para a 2a Loja do mesmo Lojista, opera exclusivamente nela', async () => {
    mocks.cookieValue = UUID_LOJA_2;
    const res = await lojaDaSessao();
    expect(res.ok).toBe(true);
    expect(res.loja?.id).toBe(UUID_LOJA_2);
    expect(res.loja?.slug).toBe('otica-jardins');
    expect(mocks.lojaDoUsuarioPorId).toHaveBeenCalledWith('lojista-1', UUID_LOJA_2);
  });

  it('ignora cookie adulterado com ID de Loja de outro Lojista (sem vazamento)', async () => {
    mocks.cookieValue = UUID_LOJA_OUTRO;
    const loja = await resolverLojaAtivaDoUsuario('lojista-1');
    expect(mocks.lojaDoUsuarioPorId).toHaveBeenCalledWith('lojista-1', UUID_LOJA_OUTRO);
    expect(loja?.id).toBe(UUID_LOJA_1);
  });

  it('ignora cookie malformado sem consultar lojaDoUsuarioPorId', async () => {
    mocks.cookieValue = 'nao-e-uuid';
    const loja = await resolverLojaAtivaDoUsuario('lojista-1');
    expect(mocks.lojaDoUsuarioPorId).not.toHaveBeenCalled();
    expect(loja?.id).toBe(UUID_LOJA_1);
  });
});

describe('POST /api/lojas/ativa (troca explícita de Loja)', () => {
  it('retorna 401 sem autenticação', async () => {
    mocks.sessaoAtual = null;
    const req = new NextRequest('http://app.localhost:3000/api/lojas/ativa', {
      method: 'POST',
      body: JSON.stringify({ lojaId: UUID_LOJA_2 }),
    });
    const res = await postLojaAtiva(req);
    expect(res.status).toBe(401);
  });

  it('retorna 403 se o Lojista tentar ativar Loja de outro Lojista', async () => {
    const req = new NextRequest('http://app.localhost:3000/api/lojas/ativa', {
      method: 'POST',
      body: JSON.stringify({ lojaId: UUID_LOJA_OUTRO }),
    });
    const res = await postLojaAtiva(req);
    expect(res.status).toBe(403);
    expect(res.cookies.get(COOKIE_LOJA_ATIVA)).toBeUndefined();
  });

  it('define cookie httpOnly provotica_loja_ativa ao trocar para Loja própria', async () => {
    const req = new NextRequest('http://app.localhost:3000/api/lojas/ativa', {
      method: 'POST',
      body: JSON.stringify({ lojaId: UUID_LOJA_2 }),
    });
    const res = await postLojaAtiva(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.loja.id).toBe(UUID_LOJA_2);
    const cookie = res.cookies.get(COOKIE_LOJA_ATIVA);
    expect(cookie?.value).toBe(UUID_LOJA_2);
  });
});

describe('GET /api/lojas e POST /api/lojas', () => {
  it('GET /api/lojas lista Lojas com contadores, saldo de Créditos e cobrança consolidada com 10% off', async () => {
    mocks.cookieValue = UUID_LOJA_2;
    const res = await getLojas();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.lojaAtivaId).toBe(UUID_LOJA_2);
    expect(body.lojas).toHaveLength(2);
    expect(body.lojas[0]).toMatchObject({
      id: UUID_LOJA_1,
      atual: false,
      totalArmacoes: 12,
      saldoCreditos: 10,
      noAr: true,
    });
    expect(body.lojas[1]).toMatchObject({
      id: UUID_LOJA_2,
      atual: true,
    });
    expect(body.cobranca).toMatchObject({
      lojasAtivas: 2,
      descontoAplicado: true,
      percentualDesconto: 10,
      totalCentavos: 23382,
      simulacaoDuasLojasMensalCentavos: 23382,
      simulacaoDuasLojasAnualCentavos: 233820,
    });
  });

  it('POST /api/lojas cria nova Loja com slug validado e credita 10 Créditos de boas-vindas', async () => {
    const req = new NextRequest('http://app.localhost:3000/api/lojas', {
      method: 'POST',
      body: JSON.stringify({
        nome: 'Ótica Jardins',
        slug: 'otica-jardins',
      }),
    });
    const res = await postLojas(req);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.sucesso).toBe(true);
    expect(body.creditosBoasVindas).toBe(10);
    expect(body.loja.id).toBe(UUID_LOJA_2);

    expect(mocks.criarLoja).toHaveBeenCalledWith({
      userId: 'lojista-1',
      nome: 'Ótica Jardins',
      whatsapp: LOJA_1.whatsapp,
      slug: 'otica-jardins',
      plano: 'vitrine',
    });

    expect(mocks.creditarLoja).toHaveBeenCalledWith(
      expect.objectContaining({
        lojaId: UUID_LOJA_2,
        origem: 'boas_vindas',
        quantidade: 10,
        tipo: 'boas_vindas',
        chave: `boas_vindas:loja:${UUID_LOJA_2}`,
      }),
    );

    expect(mocks.salvarAssinatura).toHaveBeenCalledWith(
      expect.objectContaining({
        lojaId: UUID_LOJA_2,
        planoId: 'vitrine',
        status: 'ativa',
        creditosPlanoEntregues: true,
      }),
    );
  });

  it('POST /api/lojas rejeita slug ocupado ou reservado com 400', async () => {
    mocks.slugStatus.mockResolvedValue('ocupado');
    const req = new NextRequest('http://app.localhost:3000/api/lojas', {
      method: 'POST',
      body: JSON.stringify({
        nome: 'Ótica Duplicada',
        slug: 'otica-centro',
      }),
    });
    const res = await postLojas(req);
    expect(res.status).toBe(400);
    expect(mocks.criarLoja).not.toHaveBeenCalled();
  });
});
