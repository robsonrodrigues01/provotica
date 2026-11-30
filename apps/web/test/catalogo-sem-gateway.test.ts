import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const lojaAtiva = vi.hoisted(() => ({
  lojaId: '00000000-0000-4000-8000-000000000001',
  nome: 'Ótica Exemplo',
  slug: 'otica-exemplo',
  assinatura: { status: 'ativa', periodoFim: '2999-01-01T00:00:00.000Z' },
}));

vi.mock('@provotica/db', async (original) => ({
  ...(await original<typeof import('@provotica/db')>()),
  obterDisponibilidadeLojaPorSlug: vi.fn(async () => lojaAtiva),
  registrarEvento: vi.fn(async () => undefined),
}));

import { verificarDisponibilidadeLoja } from '@/lib/catalogo-publico';
import { limparLimitadores, registrarEventoPublico } from '@/lib/eventos-catalogo';

describe('catálogo público em produção sem a chave da AbacatePay', () => {
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ABACATEPAY_API_KEY', '');
    limparLimitadores();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('abre a loja com assinatura ativa', async () => {
    await expect(verificarDisponibilidadeLoja(lojaAtiva.slug)).resolves.toMatchObject({
      disponivel: true,
      nomeLoja: lojaAtiva.nome,
    });
  });

  it('registra a visita no catálogo da loja', async () => {
    const res = await registrarEventoPublico(
      new NextRequest(`https://provotica.vercel.app/api/eventos/${lojaAtiva.slug}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
          'x-forwarded-for': '203.0.113.10',
        },
        body: JSON.stringify({ tipo: 'visita' }),
      }),
      lojaAtiva.slug,
    );
    expect(res.status).toBe(204);
  });
});
