import { it, expect } from 'vitest';
import { criarEmpresaTeste } from './helpers/empresa';
import {
  criarChaveApi,
  getSqlOwner,
  listarChavesApi,
  selecionarWebhooks,
} from '@provotica/db';

it('Console: páginas, permissões, isolamento da empresa e ambiente', async () => {
  const a = await criarEmpresaTeste();
  const sql = getSqlOwner();
  const base = 'http://127.0.0.1:' + process.env.TEST_SERVER_PORT;
  const outra = crypto.randomUUID();
  const headers = (cookie: string) => ({
    cookie,
    'x-forwarded-host': 'console.localhost:' + process.env.TEST_SERVER_PORT,
    'x-console': a.empresaId + ':test',
  });
  const enviar = (
    cookie: string,
    acao: string,
    dados: Record<string, string> = {},
  ) =>
    fetch(base + '/api/console/' + acao, {
      method: 'POST',
      headers: headers(cookie),
      body: new URLSearchParams(dados),
    });
  try {
    await sql`INSERT INTO empresas(id,nome) VALUES (${outra},'Outra empresa')`;
    expect((await enviar('', 'criar')).status).toBe(401);
    for (const cookie of [a.marketing, a.financeiro]) {
      for (const acao of ['criar', 'revogar', 'webhook', 'excluir'])
        expect((await enviar(cookie, acao)).status).toBe(403);
    }
    const externa = await criarChaveApi(outra, {
      ambiente: 'test',
      tipo: 'secreta',
      nome: 'Outra',
    });
    const live = await criarChaveApi(a.empresaId, {
      ambiente: 'live',
      tipo: 'secreta',
      nome: 'Produção',
    });
    for (const id of [externa.registro.id, live.registro.id])
      expect((await enviar(a.dev, 'revogar', { id })).status).toBe(404);
    for (const cookie of [a.admin, a.dev]) {
      const nova = await enviar(cookie, 'criar', {
        tipo: 'secreta',
        nome: 'Servidor',
      });
      expect(nova.status).toBe(200);
      const { segredo } = await nova.json();
      expect(segredo).toMatch(/^sk_test_/);
      const [chave] = await listarChavesApi(a.empresaId, 'test');
      expect((await enviar(cookie, 'revogar', { id: chave.id })).status).toBe(
        200,
      );
      const hook = await enviar(cookie, 'webhook', {
        url: 'https://example.com/endpoint',
        evento: 'job.done',
      });
      expect(hook.status).toBe(200);
      const [w] = await selecionarWebhooks(a.empresaId, 'test');
      expect((await enviar(cookie, 'excluir', { id: w.id })).status).toBe(200);
    }
    for (const path of [
      '',
      '/jobs',
      '/chaves',
      '/biblioteca',
      '/dominios',
      '/webhooks',
      '/sandbox',
    ]) {
      const res = await fetch(base + '/console' + path, {
        headers: headers(a.admin),
        redirect: 'manual',
      });
      expect(res.status, path).toBe(200);
      const html = await res.text();
      expect(html).toContain('Console teste');
      expect(html).not.toContain(externa.chave);
      expect(html).not.toContain(live.chave);
    }
  } finally {
    await sql`DELETE FROM empresas WHERE id=${outra}`;
    await a.limpar();
  }
}, 240000);
