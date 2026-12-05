// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { POSICOES_FOTO } from '@provotica/shared';
import { Assistente } from '@/app/(painel)/painel/armacoes/[id]/assistente';

vi.mock('next/navigation', () => ({ useRouter: () => ({}) }));
vi.mock('next/link', () => ({ default: 'a' }));
vi.mock('@/app/(loja)/loja-site/[slug]/p/[id]/visualizador-3d', () => ({ Visualizador3D: () => null }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each(['rede', 'http'] as const)('aguarda confirmação após falha %s no POST de geração', async (falha) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
  const inicial = {
    id: 'armacao', status: 'fotos_ok' as const, marca: 'Exemplo', modelo: 'Solar', descricao: 'Descrição',
    material: 'acetato', precoCentavos: null, frenteMm: 52, ponteMm: 18, hasteMm: 140,
    corArmacao: null, corLente: null, geracaoErro: null, glbUrl: null, extras: [],
    capturas: POSICOES_FOTO.map((posicao) => ({ posicao, url: `https://fotos.exemplo.test/${posicao}.jpg`, urlTratada: null })),
  };
  const fetch = vi.fn();
  if (falha === 'rede') fetch.mockRejectedValueOnce(new Error('resposta perdida'));
  else fetch.mockResolvedValueOnce(new Response(null, { status: 500 }));
  fetch
    .mockResolvedValueOnce(Response.json(inicial))
    .mockResolvedValueOnce(Response.json({ ...inicial, status: 'gerando' }))
    .mockResolvedValueOnce(Response.json({ ...inicial, status: 'pronta', glbUrl: 'https://fotos.exemplo.test/solar.glb' }));
  vi.stubGlobal('fetch', fetch);

  const destino = document.createElement('div');
  const raiz = createRoot(destino);
  try {
    await act(async () => {
      raiz.render(React.createElement(Assistente, { inicial, gerar3d: true, saldo: 1, urlLoja: 'https://exemplo.test' }));
    });
    const gerar = [...destino.querySelectorAll('button')].find((b) => b.textContent === 'Gerar 3D (1 crédito)');
    expect(gerar).toBeDefined();
    await act(async () => { gerar!.click(); });
    expect(destino.textContent).toContain('Confirmação pendente');

    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(destino.textContent).toContain('Confirmação pendente');
    expect(destino.textContent).not.toContain('Gerar 3D (1 crédito)');

    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(destino.textContent).toContain('Confirmação pendente');

    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(destino.textContent).toContain('Publicar na loja');
    expect(fetch.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
  } finally {
    await act(async () => { raiz.unmount(); });
  }
});
