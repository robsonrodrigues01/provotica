import { describe, it, expect, vi } from 'vitest';
import { criarHandlerVendas } from '../lib/empresas-vendas';
import type { NovoLeadEmpresa } from '@provotica/db';

const ORIGEM = 'https://empresas.provotica.com.br';
let seqIp = 0;

const LEAD_VALIDO = {
  nome: 'Maria Souza',
  email: 'maria@suarede.com.br',
  empresa: 'Rede Exemplo de Óticas',
  cargo: 'Gerente de e-commerce',
  volumeSkus: 'Até 500 armações',
  numeroLojas: 'Até 20 lojas',
  plataforma: 'Shopify',
  objetivo: 'Colocar prova virtual nas páginas de produto.',
  consentimento: true,
};

function criarRequest(body: unknown, opcoes: { origin?: string; contentType?: string; ip?: string } = {}) {
  const ip = opcoes.ip || `198.51.100.${++seqIp}`;
  return new Request(`${ORIGEM}/api/empresas/vendas`, {
    method: 'POST',
    headers: {
      origin: opcoes.origin ?? ORIGEM,
      'content-type': opcoes.contentType ?? 'application/json',
      'x-forwarded-for': ip,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('POST /api/empresas/vendas — validação, persistência e proteção', () => {
  it('valida e persiste o lead B2B completo retornando 201 com id e confirmação', async () => {
    const gravar = vi.fn(async (_lead: NovoLeadEmpresa) => ({
      id: '11111111-2222-3333-4444-555555555555',
      criadoEm: '2026-12-20T01:00:00.000Z',
    }));
    const handler = criarHandlerVendas({ persistirLead: gravar });

    const res = await handler(
      criarRequest({
        ...LEAD_VALIDO,
        nome: '  Maria Souza  ',
        email: '  MARIA@suarede.com.br  ',
      }),
    );

    expect(res.status).toBe(201);
    const json = (await res.json()) as { id: string; mensagem: string };
    expect(json.id).toBe('11111111-2222-3333-4444-555555555555');
    expect(json.mensagem).toContain('Recebemos');

    expect(gravar).toHaveBeenCalledOnce();
    expect(gravar.mock.calls[0][0]).toMatchObject({
      nome: 'Maria Souza',
      email: 'maria@suarede.com.br',
      empresa: 'Rede Exemplo de Óticas',
      cargo: 'Gerente de e-commerce',
      volumeSkus: 'Até 500 armações',
      numeroLojas: 'Até 20 lojas',
      plataforma: 'Shopify',
      objetivo: 'Colocar prova virtual nas páginas de produto.',
      consentimento: true,
    });
  });

  it('rejeita ausência de campos obrigatórios, e-mail inválido e consentimento falso sem persistir', async () => {
    const gravar = vi.fn(async () => ({ id: 'id', criadoEm: new Date().toISOString() }));
    const handler = criarHandlerVendas({ persistirLead: gravar });

    expect((await handler(criarRequest({ ...LEAD_VALIDO, consentimento: false }))).status).toBe(400);
    expect((await handler(criarRequest({ ...LEAD_VALIDO, email: 'invalido' }))).status).toBe(400);
    expect((await handler(criarRequest({ ...LEAD_VALIDO, nome: '' }))).status).toBe(400);
    expect((await handler(criarRequest({ ...LEAD_VALIDO, empresa: '' }))).status).toBe(400);
    expect((await handler(criarRequest({ ...LEAD_VALIDO, cargo: '' }))).status).toBe(400);
    expect((await handler(criarRequest({ ...LEAD_VALIDO, volumeSkus: '' }))).status).toBe(400);
    expect((await handler(criarRequest({ ...LEAD_VALIDO, numeroLojas: '' }))).status).toBe(400);
    expect((await handler(criarRequest({ ...LEAD_VALIDO, plataforma: '' }))).status).toBe(400);
    expect((await handler(criarRequest({ ...LEAD_VALIDO, objetivo: '' }))).status).toBe(400);
    expect((await handler(criarRequest({ ...LEAD_VALIDO, objetivo: 'x'.repeat(3001) }))).status).toBe(400);
    expect((await handler(criarRequest('nao-json', { contentType: 'text/plain' }))).status).toBe(415);
    expect((await handler(criarRequest({ ...LEAD_VALIDO, objetivo: 'x'.repeat(20_000) }))).status).toBe(413);
    expect(gravar).not.toHaveBeenCalled();
  });

  it('aplica rate limit por IP (429 com Retry-After)', async () => {
    const gravar = vi.fn(async () => ({ id: 'id', criadoEm: new Date().toISOString() }));
    const handler = criarHandlerVendas({ persistirLead: gravar, maxPorIp: 3 });
    const ipFixo = `203.0.113.${++seqIp}`;

    for (let i = 0; i < 3; i++) {
      expect((await handler(criarRequest(LEAD_VALIDO, { ip: ipFixo }))).status).toBe(201);
    }
    const bloqueado = await handler(criarRequest(LEAD_VALIDO, { ip: ipFixo }));
    expect(bloqueado.status).toBe(429);
    expect(bloqueado.headers.get('retry-after')).toBe('60');
    expect(gravar).toHaveBeenCalledTimes(3);
  });

  it('retorna 503 sem vazar detalhes quando o banco falha', async () => {
    const gravar = vi.fn(async () => {
      throw new Error('senha secreta do postgres');
    });
    const handler = criarHandlerVendas({ persistirLead: gravar });

    const res = await handler(criarRequest(LEAD_VALIDO));
    expect(res.status).toBe(503);
    expect(await res.text()).not.toContain('senha secreta');
  });
});
