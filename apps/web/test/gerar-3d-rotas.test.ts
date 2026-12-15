import { NextRequest, NextResponse } from 'next/server';
import { afterEach, expect, it, vi } from 'vitest';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { obterDependenciasBilling } from '@/lib/billing';
import { obterMotor, portasDoCadastro } from '@/lib/cadastro-guiado';
import { POST as comprarPack } from '@/app/api/billing/pack/route';
import { POST as gerar } from '@/app/api/cadastro-guiado/[id]/gerar/route';
import { POST as descrever } from '@/app/api/cadastro-guiado/[id]/descrever/route';

vi.mock('@/lib/loja-da-sessao', () => ({ lojaDaSessao: vi.fn(async () => ({ ok: false, resposta: new NextResponse(null, { status: 401 }) })) }));
vi.mock('@/lib/billing', () => ({ obterDependenciasBilling: vi.fn() }));
vi.mock('@/lib/cadastro-guiado', () => ({
  obterMotor: vi.fn(),
  portasDoCadastro: vi.fn(),
  cadastroParaApi: vi.fn(),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it.each(['desligada', 'ausente'] as const)('recusa compra, geração e descrição com a flag %s antes de efeitos', async (modo) => {
  vi.stubEnv('GERAR_3D_HABILITADO', modo === 'desligada' ? 'nao' : undefined);
  const contexto = { params: Promise.resolve({ id: 'armacao-exemplo' }) };
  const requisicao = (rota: string) => new NextRequest(`https://exemplo.test/api/${rota}`, { method: 'POST' });

  const respostas = await Promise.all([
    comprarPack(requisicao('billing/pack')),
    gerar(requisicao('cadastro-guiado/armacao-exemplo/gerar'), contexto),
    descrever(requisicao('cadastro-guiado/armacao-exemplo/descrever'), contexto),
  ]);
  for (const resposta of respostas) {
    expect(resposta.status).toBe(503);
    await expect(resposta.json()).resolves.toMatchObject({ erro: 'gerar_3d_indisponivel' });
  }
  expect(lojaDaSessao).not.toHaveBeenCalled();
  expect(obterDependenciasBilling).not.toHaveBeenCalled();
  expect(obterMotor).not.toHaveBeenCalled();
  expect(portasDoCadastro).not.toHaveBeenCalled();
});

it('mantém a exigência de sessão nas três rotas com a flag ligada', async () => {
  vi.stubEnv('GERAR_3D_HABILITADO', 'sim');
  const contexto = { params: Promise.resolve({ id: 'armacao-exemplo' }) };
  const requisicao = new NextRequest('https://exemplo.test/api/rota-3d', { method: 'POST' });
  const respostas = await Promise.all([comprarPack(requisicao), gerar(requisicao, contexto), descrever(requisicao, contexto)]);
  expect(respostas.map((resposta) => resposta.status)).toEqual([401, 401, 401]);
  expect(lojaDaSessao).toHaveBeenCalledTimes(3);
});
