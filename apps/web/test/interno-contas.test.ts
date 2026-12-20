import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  obterSessao: vi.fn(),
  obterOperadorInternoPorUsuario: vi.fn(),
  listarEmpresasInterno: vi.fn(),
  obterEmpresaInterno: vi.fn(),
  criarEmpresaInterno: vi.fn(),
  atualizarEmpresaInterno: vi.fn(),
  alterarStatusEmpresaInterno: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  forbidden: vi.fn(() => {
    throw new Error('NEXT_FORBIDDEN');
  }),
  headers: vi.fn(async () => new Headers({ 'x-pathname': '/interno/contas' })),
}));

vi.mock('next/navigation', () => ({
  redirect: mocks.redirect,
  forbidden: mocks.forbidden,
}));

vi.mock('next/headers', () => ({
  headers: mocks.headers,
}));

vi.mock('@/lib/sessao', () => ({
  obterSessao: mocks.obterSessao,
}));

vi.mock('@provotica/db', () => ({
  obterOperadorInternoPorUsuario: mocks.obterOperadorInternoPorUsuario,
  listarEmpresasInterno: mocks.listarEmpresasInterno,
  obterEmpresaInterno: mocks.obterEmpresaInterno,
  criarEmpresaInterno: mocks.criarEmpresaInterno,
  atualizarEmpresaInterno: mocks.atualizarEmpresaInterno,
  alterarStatusEmpresaInterno: mocks.alterarStatusEmpresaInterno,
  ehStatusEmpresaValido: (v: string) =>
    ['ativa', 'em_teste', 'limite_atingido', 'suspensa'].includes(v),
}));

import { GET as listarContas, POST as criarConta } from '../app/api/interno/contas/route';
import {
  GET as obterConta,
  PATCH as atualizarConta,
} from '../app/api/interno/contas/[id]/route';
import { exigirOperadorInternoPagina } from '../lib/operador-interno';
import { middleware } from '../middleware';

const EMPRESA_ID = '11111111-1111-4111-8111-111111111111';
const OPERADOR_MOCK = {
  id: '99999999-9999-4999-8999-999999999999',
  userId: 'user-op-1',
  email: 'equipe@provotica.com.br',
  nome: 'Operador Provótica',
  ativo: true,
};

const EMPRESA_MOCK = {
  id: EMPRESA_ID,
  nome: 'Rede Exemplo de Óticas',
  razaoSocial: 'Rede Exemplo Ltda',
  cnpj: '12.345.678/0001-90',
  plano: 'Rede, negociado',
  status: 'ativa' as const,
  precoArmacaoCentavos: 1500,
  precoProvaCentavos: 20,
  formaCobranca: 'Faturado, boleto',
  limiteArmacoesMes: 1500,
  limiteProvasMes: 50000,
  limiteReqMin: 120,
  armacoesUsadasMes: 1240,
  provasUsadasMes: 18730,
  maxMarcas: 3,
  totalMarcas: 3,
  faturaUnica: true,
  mostrarSeloProvotica: true,
  contratoAssinadoEm: '2026-01-10',
  dpaAssinadoEm: '2026-01-10',
  criadoEm: '2026-01-10T10:00:00.000Z',
  atualizadoEm: '2026-01-10T10:00:00.000Z',
  marcas: [],
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Guarda de Operador interno e API /api/interno/contas', () => {
  it('retorna 401 sem sessao em GET/POST/PATCH e nunca consulta dados', async () => {
    mocks.obterSessao.mockResolvedValue(null);

    const resGet = await listarContas(new NextRequest('http://interno.localhost:3000/api/interno/contas'));
    expect(resGet.status).toBe(401);

    const resPost = await criarConta(
      new NextRequest('http://interno.localhost:3000/api/interno/contas', {
        method: 'POST',
        body: JSON.stringify({ nome: 'Teste' }),
      }),
    );
    expect(resPost.status).toBe(401);

    const resPatch = await atualizarConta(
      new NextRequest(`http://interno.localhost:3000/api/interno/contas/${EMPRESA_ID}`, {
        method: 'PATCH',
        body: JSON.stringify({ acao: 'suspender' }),
      }),
      { params: Promise.resolve({ id: EMPRESA_ID }) },
    );
    expect(resPatch.status).toBe(401);

    expect(mocks.listarEmpresasInterno).not.toHaveBeenCalled();
    expect(mocks.criarEmpresaInterno).not.toHaveBeenCalled();
    expect(mocks.alterarStatusEmpresaInterno).not.toHaveBeenCalled();
  });

  it('retorna 403 para Lojista ou Membro da Empresa autenticado sem vazar dados', async () => {
    mocks.obterSessao.mockResolvedValue({
      usuario: { id: 'user-lojista-1', email: 'lojista@otica.com', name: 'Lojista' },
    });
    mocks.obterOperadorInternoPorUsuario.mockResolvedValue(null);

    const resList = await listarContas(
      new NextRequest('http://interno.localhost:3000/api/interno/contas'),
    );
    expect(resList.status).toBe(403);
    const bodyList = await resList.json();
    expect(bodyList).toEqual({ erro: 'Acesso restrito a operadores internos' });
    expect(bodyList).not.toHaveProperty('empresas');

    const resDetalhe = await obterConta(
      new NextRequest(`http://interno.localhost:3000/api/interno/contas/${EMPRESA_ID}`),
      { params: Promise.resolve({ id: EMPRESA_ID }) },
    );
    expect(resDetalhe.status).toBe(403);

    const resPatch = await atualizarConta(
      new NextRequest(`http://interno.localhost:3000/api/interno/contas/${EMPRESA_ID}`, {
        method: 'PATCH',
        body: JSON.stringify({ limiteArmacoesMes: 99999 }),
      }),
      { params: Promise.resolve({ id: EMPRESA_ID }) },
    );
    expect(resPatch.status).toBe(403);

    expect(mocks.listarEmpresasInterno).not.toHaveBeenCalled();
    expect(mocks.obterEmpresaInterno).not.toHaveBeenCalled();
    expect(mocks.atualizarEmpresaInterno).not.toHaveBeenCalled();
  });

  it('permite Operador interno listar contas com busca e filtro de status', async () => {
    mocks.obterSessao.mockResolvedValue({
      usuario: { id: OPERADOR_MOCK.userId, email: OPERADOR_MOCK.email, name: OPERADOR_MOCK.nome },
    });
    mocks.obterOperadorInternoPorUsuario.mockResolvedValue(OPERADOR_MOCK);
    mocks.listarEmpresasInterno.mockResolvedValue([EMPRESA_MOCK]);

    const res = await listarContas(
      new NextRequest('http://interno.localhost:3000/api/interno/contas?busca=Rede&status=ativa'),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.empresas).toHaveLength(1);
    expect(body.empresas[0].nome).toBe('Rede Exemplo de Óticas');
    expect(mocks.listarEmpresasInterno).toHaveBeenCalledWith(OPERADOR_MOCK.id, {
      busca: 'Rede',
      status: 'ativa',
    });
  });

  it('permite Operador interno criar nova conta e valida campos obrigatorios', async () => {
    mocks.obterSessao.mockResolvedValue({
      usuario: { id: OPERADOR_MOCK.userId, email: OPERADOR_MOCK.email, name: OPERADOR_MOCK.nome },
    });
    mocks.obterOperadorInternoPorUsuario.mockResolvedValue(OPERADOR_MOCK);
    mocks.criarEmpresaInterno.mockResolvedValue(EMPRESA_MOCK);

    const resInvalido = await criarConta(
      new NextRequest('http://interno.localhost:3000/api/interno/contas', {
        method: 'POST',
        body: JSON.stringify({ nome: '   ' }),
      }),
    );
    expect(resInvalido.status).toBe(400);

    const resOk = await criarConta(
      new NextRequest('http://interno.localhost:3000/api/interno/contas', {
        method: 'POST',
        body: JSON.stringify({
          nome: 'Rede Exemplo de Óticas',
          plano: 'Rede, negociado',
          status: 'ativa',
          precoArmacaoCentavos: 1500,
          precoProvaCentavos: 20,
          formaCobranca: 'Faturado, boleto',
          limiteArmacoesMes: 1500,
          limiteProvasMes: 50000,
          limiteReqMin: 120,
          maxMarcas: 3,
          mostrarSeloProvotica: true,
          contratoAssinadoEm: '2026-01-10',
          dpaAssinadoEm: '2026-01-10',
        }),
      }),
    );
    expect(resOk.status).toBe(201);
    const bodyOk = await resOk.json();
    expect(bodyOk.empresa.id).toBe(EMPRESA_ID);
    expect(mocks.criarEmpresaInterno).toHaveBeenCalledTimes(1);
  });

  it('permite Operador interno editar limites/contrato e suspender/reativar conta', async () => {
    mocks.obterSessao.mockResolvedValue({
      usuario: { id: OPERADOR_MOCK.userId, email: OPERADOR_MOCK.email, name: OPERADOR_MOCK.nome },
    });
    mocks.obterOperadorInternoPorUsuario.mockResolvedValue(OPERADOR_MOCK);
    mocks.atualizarEmpresaInterno.mockResolvedValue({
      ...EMPRESA_MOCK,
      limiteArmacoesMes: 2000,
      mostrarSeloProvotica: false,
    });
    mocks.alterarStatusEmpresaInterno
      .mockResolvedValueOnce({ ...EMPRESA_MOCK, status: 'suspensa' })
      .mockResolvedValueOnce({ ...EMPRESA_MOCK, status: 'ativa' });

    const resEdit = await atualizarConta(
      new NextRequest(`http://interno.localhost:3000/api/interno/contas/${EMPRESA_ID}`, {
        method: 'PATCH',
        body: JSON.stringify({
          limiteArmacoesMes: 2000,
          mostrarSeloProvotica: false,
        }),
      }),
      { params: Promise.resolve({ id: EMPRESA_ID }) },
    );
    expect(resEdit.status).toBe(200);
    expect((await resEdit.json()).empresa.limiteArmacoesMes).toBe(2000);

    const resSuspender = await atualizarConta(
      new NextRequest(`http://interno.localhost:3000/api/interno/contas/${EMPRESA_ID}`, {
        method: 'PATCH',
        body: JSON.stringify({ acao: 'suspender' }),
      }),
      { params: Promise.resolve({ id: EMPRESA_ID }) },
    );
    expect(resSuspender.status).toBe(200);
    expect((await resSuspender.json()).empresa.status).toBe('suspensa');
    expect(mocks.alterarStatusEmpresaInterno).toHaveBeenCalledWith(
      OPERADOR_MOCK.id,
      EMPRESA_ID,
      'suspensa',
    );

    const resReativar = await atualizarConta(
      new NextRequest(`http://interno.localhost:3000/api/interno/contas/${EMPRESA_ID}`, {
        method: 'PATCH',
        body: JSON.stringify({ acao: 'reativar' }),
      }),
      { params: Promise.resolve({ id: EMPRESA_ID }) },
    );
    expect(resReativar.status).toBe(200);
    expect((await resReativar.json()).empresa.status).toBe('ativa');
    expect(mocks.alterarStatusEmpresaInterno).toHaveBeenCalledWith(
      OPERADOR_MOCK.id,
      EMPRESA_ID,
      'ativa',
    );
  });

  it('middleware roteia interno.provotica.com.br para /interno/*', () => {
    const reqRoot = new NextRequest('http://interno.provotica.com.br/', {
      headers: { host: 'interno.provotica.com.br' },
    });
    const resRoot = middleware(reqRoot);
    expect(resRoot.headers.get('x-middleware-rewrite')).toContain('/interno');

    const reqContas = new NextRequest('http://interno.provotica.com.br/contas', {
      headers: { host: 'interno.provotica.com.br' },
    });
    const resContas = middleware(reqContas);
    expect(resContas.headers.get('x-middleware-rewrite')).toContain('/interno/contas');
  });

  it('exigirOperadorInternoPagina redireciona sem sessao e chama forbidden() (403) para nao-operador', async () => {
    mocks.obterSessao.mockResolvedValueOnce(null);
    await expect(exigirOperadorInternoPagina()).rejects.toThrow(
      'NEXT_REDIRECT:/entrar?proximo=%2Finterno%2Fcontas',
    );

    mocks.obterSessao.mockResolvedValueOnce({
      usuario: { id: 'user-membro-empresa', email: 'dev@empresa.com', name: 'Dev' },
    });
    mocks.obterOperadorInternoPorUsuario.mockResolvedValueOnce(null);
    await expect(exigirOperadorInternoPagina()).rejects.toThrow('NEXT_FORBIDDEN');

    mocks.obterSessao.mockResolvedValueOnce({
      usuario: { id: OPERADOR_MOCK.userId, email: OPERADOR_MOCK.email, name: OPERADOR_MOCK.nome },
    });
    mocks.obterOperadorInternoPorUsuario.mockResolvedValueOnce(OPERADOR_MOCK);
    const res = await exigirOperadorInternoPagina();
    expect(res.operador.id).toBe(OPERADOR_MOCK.id);
  });
});
