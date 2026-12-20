// API publica /v1 ponta a ponta: servidor real, banco real (branch dev) e armazenamento local.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  adicionarDominio,
  closeAll,
  criarChaveApi,
  criarJob3dComFranquia,
  getSqlApp,
  getSqlOwner,
  iniciarJob3d,
  listarChavesApi,
  listarDominios,
  listarEmpresasComPendencias,
  listarEntregasWebhook,
  obterJob3d,
  removerDominio,
  removerWebhook,
  revisarJob3d,
  revogarChaveApi,
  type Job3d,
} from '@provotica/db';
import { MotorFalso } from '@provotica/motor';
import { CHECKLIST_QA, idInternoJob3d, idPublicoJob3d, type AmbienteEmpresa, type ChecklistQa } from '@provotica/shared';
import { criarArmazenamento } from '@provotica/storage';
import { processarPendenciasEmpresa, registroTxtDominio, verificarDominio } from '../lib/api-publica';
import { processarJob3d } from '../lib/jobs-3d';
import type { enviarWebhook } from '../lib/webhook-envio';
import { criarWebhook, despacharWebhooks, listarWebhooks, reenviarEntrega, rotacionarSegredoWebhook } from '../lib/webhooks-empresa';

const PORT = Number(process.env.TEST_SERVER_PORT);
if (!PORT) throw new Error('Servidor de teste nao iniciado (rode pelo vitest do apps/web).');
process.env.STORAGE_DRIVER = 'local';
process.env.GERAR_3D_HABILITADO = 'sim';
const sufixo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const sql = getSqlOwner();
const empresas: string[] = [];
let operadorId = '';
let jpg: Buffer;

type Conta = { id: string; live: string; test: string };

async function novaConta(status = 'ativa', limite = 5): Promise<Conta> {
  const [e] = await sql`
    INSERT INTO empresas (nome, status, limite_armacoes_mes, limite_req_min)
    VALUES (${`API ${sufixo}`}, ${status}, ${limite}, 1000) RETURNING id`;
  empresas.push(e.id);
  const chave = async (ambiente: AmbienteEmpresa) =>
    (await criarChaveApi(e.id, { nome: 'Teste', tipo: 'secreta', ambiente })).chave;
  return { id: e.id, live: await chave('live'), test: await chave('test') };
}

const usadas = async (id: string) => (await sql`SELECT armacoes_usadas_mes AS n FROM empresas WHERE id = ${id}`)[0].n as number;

function chamar(caminho: string, chave: string | null, init: RequestInit = {}, host = 'api.localhost') {
  return fetch(`http://127.0.0.1:${PORT}${caminho}`, {
    ...init,
    headers: {
      Host: `${host}:${PORT}`,
      'x-forwarded-host': `${host}:${PORT}`,
      ...(chave && { Authorization: `Bearer ${chave}` }),
      ...(init.headers as Record<string, string>),
    },
  });
}

/** Fotos diferentes entre si: bytes depois do fim do JPG nao mudam a imagem. */
const foto = (n: number) => new Blob([new Uint8Array(jpg), new Uint8Array([n])], { type: 'image/jpeg' });

function formulario(sku: string | null, fotos: Blob[] = [foto(1), foto(2), foto(3)], extra: Record<string, string> = {}) {
  const f = new FormData();
  if (sku !== null) f.append('sku', sku);
  fotos.forEach((b, i) => f.append('photos', b, `${i}.jpg`));
  for (const [k, v] of Object.entries(extra)) f.append(k, v);
  return f;
}

const enviar = (chave: string | null, corpo: BodyInit, headers?: Record<string, string>) =>
  chamar('/v1/frames', chave, { method: 'POST', body: corpo, headers });

async function esperarStatus(conta: Conta, publico: string, status: string): Promise<Job3d> {
  const id = idInternoJob3d(publico)!;
  let job: Job3d | null = null;
  for (let i = 0; i < 100; i++) {
    job = await obterJob3d(conta.id, id);
    if (job?.status === status) return job;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`job em ${job?.status}, esperado ${status}`);
}

const aprovar = (jobId: string) =>
  revisarJob3d(operadorId, jobId, {
    decisao: 'aprovar',
    checklist: Object.fromEntries(CHECKLIST_QA.map((i) => [i.id, true])) as ChecklistQa,
  });

/** Job criado neste processo: o servidor de teste nao agenda nada para ele. */
async function jobDireto(conta: Conta, ambiente: AmbienteEmpresa, sku: string): Promise<Job3d> {
  const r = await criarJob3dComFranquia(conta.id, {
    ambiente,
    sku,
    nome: sku,
    ficha: { marca: null, modelo: sku, material: null, frenteMm: null, ponteMm: null, hasteMm: null },
    fotos: [],
  });
  if (!r.ok) throw new Error(r.erro);
  return r.job;
}

beforeAll(async () => {
  jpg = await readFile(path.join(process.cwd(), 'public', 'marketing', 'hero.jpg'));
  const [op] = await sql`
    INSERT INTO operadores_internos (user_id, email, nome)
    VALUES (${`api-${sufixo}`}, ${`api-${sufixo}@example.com`}, 'Operador API') RETURNING id`;
  operadorId = op.id;
});

afterAll(async () => {
  const arm = criarArmazenamento();
  for (const id of empresas) {
    const jobs = await sql`SELECT fotos, glb_chave FROM jobs_3d WHERE empresa_id = ${id}`;
    const chaves = jobs.flatMap((j) => [...j.fotos.map((f: { chave: string }) => f.chave), j.glb_chave].filter(Boolean));
    if (chaves.length) await arm.remover(chaves);
    await sql`DELETE FROM empresas WHERE id = ${id}`;
  }
  if (operadorId) {
    await sql`DELETE FROM auditoria_interna WHERE operador_id = ${operadorId}`;
    await sql`DELETE FROM operadores_internos WHERE id = ${operadorId}`;
  }
  await closeAll();
});

describe('chaves de API', () => {
  it('prefixos certos, so hash e mascara no banco, e revogacao imediata', async () => {
    const c = await novaConta();
    for (const [tipo, ambiente, prefixo] of [
      ['secreta', 'live', 'sk_live_'], ['secreta', 'test', 'sk_test_'],
      ['publicavel', 'live', 'pk_live_'], ['publicavel', 'test', 'pk_test_'],
    ] as const) {
      const { chave, registro } = await criarChaveApi(c.id, { nome: prefixo, tipo, ambiente });
      expect(chave.startsWith(prefixo)).toBe(true);
      expect(registro.mascara).toBe(`${prefixo}••••${chave.slice(-4)}`);
      const r = await chamar('/v1/frames', chave);
      expect(r.status).toBe(tipo === 'secreta' ? 200 : 401);
      if (tipo === 'secreta') {
        expect(await revogarChaveApi(c.id, registro.id)).toBe(true);
        expect((await chamar('/v1/frames', chave)).status).toBe(401);
      }
      const linhas = JSON.stringify(await sql`SELECT * FROM empresa_chaves_api WHERE empresa_id = ${c.id}`);
      expect(linhas).not.toContain(chave);
      expect(JSON.stringify(await listarChavesApi(c.id))).not.toContain(chave);
    }
  });

  it('sem chave, com chave inventada ou com cabecalho errado e 401 nos 5 endpoints', async () => {
    const rotas = [
      ['POST', '/v1/frames'], ['GET', '/v1/frames'], ['GET', '/v1/jobs/job_x'],
      ['GET', '/v1/frames/A/model'], ['DELETE', '/v1/frames/A'],
    ];
    for (const [method, caminho] of rotas) {
      const r = await chamar(caminho, `sk_live_${'0'.repeat(48)}`, { method });
      expect(r.status, caminho).toBe(401);
      expect((await r.json()).error).toBe('invalid_api_key');
    }
    expect((await chamar('/v1/frames', null)).status).toBe(401);
    expect((await chamar('/v1/frames', null, { headers: { Authorization: 'Basic abc' } })).status).toBe(401);
  });
});

describe('armacoes e jobs', () => {
  let a: Conta;
  let b: Conta;
  beforeAll(async () => {
    a = await novaConta();
    b = await novaConta();
  });

  it('envio em producao: 202, gera em segundo plano, consome 1 e so mostra o GLB depois de aprovado', async () => {
    const sku = 'RB 3025.01';
    const r = await enviar(a.live, formulario(sku, undefined, { lens_width_mm: '52', material: 'metal' }));
    expect(r.status).toBe(202);
    const corpo = await r.json();
    expect(corpo).toEqual({ job_id: expect.stringMatching(/^job_[0-9a-f]{32}$/), status: 'queued' });
    expect(await usadas(a.id)).toBe(1);

    const job = await esperarStatus(a, corpo.job_id, 'review');
    expect(job.fotos.map((f) => f.posicao)).toEqual(['frente', 'lateral_esquerda', 'tres_quartos']);
    expect(job.ficha).toMatchObject({ frenteMm: 52, ponteMm: null, material: 'metal' });

    const url = `/v1/frames/${encodeURIComponent(sku)}`;
    const emRevisao = await (await chamar(`/v1/jobs/${corpo.job_id}`, a.live)).json();
    expect(emRevisao).toEqual({ id: corpo.job_id, sku, status: 'review', watermark: false, created_at: job.criadoEm });
    const cedo = await chamar(`${url}/model`, a.live);
    expect([cedo.status, (await cedo.json()).error]).toEqual([404, 'model_not_ready']);

    expect((await aprovar(job.id)).ok).toBe(true);
    const pronto = await (await chamar(`/api/v1/jobs/${corpo.job_id}`, a.live, {}, 'app.localhost')).json();
    expect(pronto.status).toBe('done');
    const modelo = await chamar(`${url}/model`, a.live);
    expect(await modelo.json()).toEqual({ sku, glb_url: pronto.glb_url });
    const glb = Buffer.from(await (await fetch(pronto.glb_url)).arrayBuffer());
    expect(glb.toString('ascii', 0, 4)).toBe('glTF');
    expect(glb.includes('marca-dagua')).toBe(false);

    const lista = async (q: string, chave = a.live) => (await (await chamar(`/v1/frames${q}`, chave)).json()).data.length;
    expect(await lista(`?sku=${encodeURIComponent(sku)}`)).toBe(1);
    expect(await lista('?status=done')).toBe(1);
    expect(await lista('?status=failed')).toBe(0);

    // Outra Empresa e o sandbox da mesma conta nao enxergam nem apagam.
    for (const chave of [b.live, a.test]) {
      expect((await chamar(`/v1/jobs/${corpo.job_id}`, chave)).status).toBe(404);
      expect((await chamar(`${url}/model`, chave)).status).toBe(404);
      expect((await chamar(url, chave, { method: 'DELETE' })).status).toBe(404);
      expect(await lista('', chave)).toBe(0);
    }

    expect((await chamar(url, a.live, { method: 'DELETE' })).status).toBe(204);
    expect((await chamar(url, a.live, { method: 'DELETE' })).status).toBe(404);
    expect((await chamar(`/v1/jobs/${corpo.job_id}`, a.live)).status).toBe(404);
    const arm = criarArmazenamento();
    for (const chave of [...job.fotos.map((f) => f.chave), job.glbChave!]) expect(await arm.ler(chave)).toBeNull();
  });

  it('sandbox nao consome franquia, vale sem contrato e o GLB sai com marca', async () => {
    const c = await novaConta('em_teste', 0);
    const r = await enviar(c.test, formulario('TESTE-1', [1, 2, 3, 4, 5, 6].map(foto)));
    expect(r.status).toBe(202);
    const { job_id } = await r.json();
    const job = await esperarStatus(c, job_id, 'review');
    expect(job).toMatchObject({ ambiente: 'test', marcaDagua: true });
    expect(job.fotos).toHaveLength(6);
    expect(await usadas(c.id)).toBe(0);
    expect((await criarArmazenamento().ler(job.glbChave!))!.includes('marca-dagua')).toBe(true);
    expect((await (await chamar(`/v1/jobs/${job_id}`, c.test)).json()).watermark).toBe(true);

    const live = await enviar(c.live, formulario('X'));
    expect([live.status, (await live.json()).error]).toEqual([402, 'contract_inactive']);
  });

  it('recusa o envio com o motivo certo e sem gastar franquia', async () => {
    const antes = await usadas(b.id);
    const casos: [string, BodyInit, number, string, RegExp][] = [
      ['sem sku', formulario(null), 400, 'invalid_sku', /sku/],
      ['sku com barra', formulario('a/b'), 400, 'invalid_sku', /barras/],
      ['medida absurda', formulario('A', undefined, { lens_width_mm: 'abc' }), 400, 'invalid_request', /./],
      ['json', JSON.stringify({ sku: 'A' }), 400, 'invalid_request', /multipart/],
      ['faltam fotos', formulario('A', [foto(1), foto(2)]), 422, 'invalid_photos', /Três quartos/],
      ['foto repetida', formulario('A', [foto(1), foto(2), foto(1)]), 422, 'invalid_photos', /repete/],
      ['nao e imagem', formulario('A', [foto(1), foto(2), new Blob(['<svg/>'], { type: 'image/png' })]), 422, 'invalid_photos', /JPG ou PNG/],
      ['fotos demais', formulario('A', [1, 2, 3, 4, 5, 6, 7].map(foto)), 422, 'invalid_photos', /máximo/],
      ['grande demais', formulario('A', [foto(1), foto(2), new Blob([new Uint8Array(4_600_000)])]), 413, 'payload_too_large', /4,5 MB/],
    ];
    for (const [nome, corpo, status, erro, mensagem] of casos) {
      const r = await enviar(b.live, corpo, typeof corpo === 'string' ? { 'content-type': 'application/json' } : undefined);
      const json = await r.json();
      expect([r.status, json.error], nome).toEqual([status, erro]);
      expect(json.message, nome).toMatch(mensagem);
    }
    expect((await chamar('/v1/frames?status=pronto', b.live)).status).toBe(400);
    expect((await chamar('/v1/frames?limit=0', b.live)).status).toBe(400);
    expect(await usadas(b.id)).toBe(antes);
  });

  it('franquia: envios simultaneos nao passam do limite, e o job que falha devolve', async () => {
    const c = await novaConta('ativa', 1);
    const corrida = await Promise.allSettled([1, 2, 3].map((n) => jobDireto(c, 'live', `F${n}`)));
    const feitos = corrida.filter((r) => r.status === 'fulfilled');
    expect(feitos).toHaveLength(1);
    const r = await enviar(c.live, formulario('F9'));
    expect([r.status, (await r.json()).error]).toEqual([402, 'quota_exceeded']);

    const job = (feitos[0] as PromiseFulfilledResult<Job3d>).value;
    const falho = await processarJob3d(c.id, job.id, new MotorFalso({ falharEm: 'frente' }));
    expect(falho?.status).toBe('failed');
    const [conta] = await sql`SELECT armacoes_usadas_mes AS n, status FROM empresas WHERE id = ${c.id}`;
    expect(conta).toMatchObject({ n: 0, status: 'ativa' });
    const publico = await (await chamar(`/v1/jobs/${idPublicoJob3d(job.id)}`, c.live)).json();
    expect(publico).toMatchObject({ status: 'failed', reason: expect.stringContaining('Frente') });
  });

  it('conta suspensa recebe 402 em tudo', async () => {
    const c = await novaConta('suspensa');
    for (const chave of [c.live, c.test]) {
      const r = await chamar('/v1/frames', chave);
      expect([r.status, (await r.json()).error]).toEqual([402, 'account_suspended']);
    }
  });

  it('limite por conta: 429 com Retry-After, somando as chaves', async () => {
    const c = await novaConta();
    await sql`UPDATE empresas SET limite_req_min = 3 WHERE id = ${c.id}`;
    // Evita a virada do minuto no meio da rajada.
    const resta = 60_000 - (Date.now() % 60_000);
    if (resta < 8_000) await new Promise((r) => setTimeout(r, resta + 500));
    const respostas = await Promise.all([c.live, c.test, c.live, c.test, c.live].map((k) => chamar('/v1/frames', k)));
    expect(respostas.map((r) => r.status).sort()).toEqual([200, 200, 200, 429, 429]);
    const espera = Number(respostas.find((r) => r.status === 429)!.headers.get('retry-after'));
    expect(espera).toBeGreaterThan(0);
    expect(espera).toBeLessThanOrEqual(60);
  });

  it('retoma job parado em processing e desiste depois de 3 quedas', async () => {
    const c = await novaConta();
    const job = await jobDireto(c, 'test', 'PARADO');
    const envelhecer = () => sql`UPDATE jobs_3d SET atualizado_em = now() - interval '11 minutes' WHERE id = ${job.id}`;
    expect((await iniciarJob3d(c.id, job.id))?.status).toBe('processing');
    expect(await iniciarJob3d(c.id, job.id)).toBeNull();
    for (let i = 0; i < 2; i++) {
      await envelhecer();
      expect((await iniciarJob3d(c.id, job.id))?.status).toBe('processing');
    }
    await envelhecer();
    expect(await listarEmpresasComPendencias()).toContain(c.id);
    await processarPendenciasEmpresa(c.id);
    expect((await obterJob3d(c.id, job.id))?.status).toBe('failed');
    expect(await listarEmpresasComPendencias()).not.toContain(c.id);
  });

  it('a rota do cron recusa chamada sem o segredo', async () => {
    expect((await chamar('/api/cron/empresas', null, {}, 'app.localhost')).status).toBe(401);
  });
});

describe('webhooks', () => {
  type Envio = { url: string; corpo: string; segredo: string };
  const coletor = (resposta: Awaited<ReturnType<typeof enviarWebhook>>) => {
    const envios: Envio[] = [];
    const fn: typeof enviarWebhook = async (url, corpo, segredo) => {
      envios.push({ url, corpo, segredo });
      await new Promise((r) => setTimeout(r, 50));
      return resposta;
    };
    return { envios, fn };
  };
  const ok = { httpStatus: 200, erro: null } as const;
  const falha = { httpStatus: 503, erro: 'resposta_nao_2xx' } as const;
  const TODOS = ['job.done', 'job.failed'];

  async function cadastrar(c: Conta, ambiente: AmbienteEmpresa, url: string, eventos = TODOS) {
    const r = await criarWebhook(c.id, { url, eventos, ambiente });
    if (!r.ok) throw new Error(r.erro);
    return r;
  }
  const falhar = async (c: Conta, ambiente: AmbienteEmpresa, sku: string) => {
    const job = await jobDireto(c, ambiente, sku);
    await processarJob3d(c.id, job.id, new MotorFalso({ falharEm: 'frente' }));
    return job;
  };

  it('valida URL e eventos, e so mostra o segredo ao criar ou trocar', async () => {
    const c = await novaConta();
    const base = { ambiente: 'live' as const, eventos: TODOS };
    expect(await criarWebhook(c.id, { ...base, url: 'http://loja.com.br' })).toEqual({ ok: false, erro: 'url_invalida' });
    expect(await criarWebhook(c.id, { ...base, url: 'https://loja.com.br', eventos: ['x'] })).toEqual({ ok: false, erro: 'eventos_invalidos' });
    const { webhook, segredo } = await cadastrar(c, 'live', 'https://loja.com.br/hook');
    expect(segredo).toMatch(/^whsec_[0-9a-f]{64}$/);
    expect(JSON.stringify(await listarWebhooks(c.id))).not.toContain(segredo);
    expect(JSON.stringify(await sql`SELECT * FROM empresa_webhooks WHERE id = ${webhook.id}`)).not.toContain(segredo.slice(6));
    const novo = await rotacionarSegredoWebhook(c.id, webhook.id);
    expect(novo?.segredo).toMatch(/^whsec_/);
    expect(novo?.segredo).not.toBe(segredo);
  });

  it('job.done e job.failed saem uma vez por endpoint do ambiente, mesmo com despacho simultaneo', async () => {
    const c = await novaConta();
    const { segredo } = await cadastrar(c, 'live', 'https://loja.com.br/live');
    await cadastrar(c, 'live', 'https://loja.com.br/so-falha', ['job.failed']);
    await cadastrar(c, 'test', 'https://loja.com.br/test');
    const falho = await falhar(c, 'live', 'W-FALHA');
    const pronto = await jobDireto(c, 'live', 'W-PRONTO');
    // Sem fotos o motor recusa; o GLB entra direto para chegar em revisao.
    await sql`UPDATE jobs_3d SET status = 'processing' WHERE id = ${pronto.id}`;
    await sql`UPDATE jobs_3d SET status = 'review', glb_chave = ${`empresas/${c.id}/glb/x.glb`} WHERE id = ${pronto.id}`;
    expect((await aprovar(pronto.id)).ok).toBe(true);

    const { envios, fn } = coletor(ok);
    await Promise.all([1, 2, 3, 4].map(() => despacharWebhooks(c.id, { enviar: fn })));
    expect(envios.map((e) => [e.url, JSON.parse(e.corpo).type]).sort()).toEqual([
      ['https://loja.com.br/live', 'job.done'],
      ['https://loja.com.br/live', 'job.failed'],
      ['https://loja.com.br/so-falha', 'job.failed'],
    ]);
    const doLive = envios.filter((e) => e.url.endsWith('/live'));
    expect(doLive.every((e) => e.segredo === segredo)).toBe(true);
    const corpos = Object.fromEntries(doLive.map((e) => [JSON.parse(e.corpo).type, JSON.parse(e.corpo)]));
    expect(corpos['job.done']).toEqual({
      type: 'job.done', job_id: idPublicoJob3d(pronto.id), sku: 'W-PRONTO', glb_url: expect.stringContaining(`empresas/${c.id}/glb/x.glb`),
    });
    expect(corpos['job.failed']).toEqual({
      type: 'job.failed', job_id: idPublicoJob3d(falho.id), sku: 'W-FALHA', reason: expect.stringContaining('Frente'),
    });
    const entregas = await listarEntregasWebhook(c.id);
    expect(entregas).toHaveLength(3);
    expect(entregas.every((e) => e.status === 'entregue' && e.httpStatus === 200 && e.tentativas === 1)).toBe(true);
  });

  it('tenta 5 vezes com espera crescente, para em falhou, e o reenvio manual entrega', async () => {
    const c = await novaConta();
    await cadastrar(c, 'test', 'https://loja.com.br/fora');
    await falhar(c, 'test', 'R-1');
    const { envios, fn } = coletor(falha);
    const vencer = () => sql`UPDATE empresa_webhook_entregas SET proxima_tentativa_em = now() WHERE empresa_id = ${c.id}`;
    for (const [i, minutos] of [1, 5, 25, 125].entries()) {
      expect(await despacharWebhooks(c.id, { enviar: fn })).toBe(1);
      const [e] = await listarEntregasWebhook(c.id);
      expect(e).toMatchObject({ status: 'pendente', tentativas: i + 1, httpStatus: 503, erro: 'resposta_nao_2xx' });
      const espera = (Date.parse(e.proximaTentativaEm!) - Date.parse(e.ultimaTentativaEm!)) / 60_000;
      expect(espera).toBeCloseTo(minutos, 1);
      expect(await despacharWebhooks(c.id, { enviar: fn })).toBe(0);
      await vencer();
    }
    await despacharWebhooks(c.id, { enviar: fn });
    const [fim] = await listarEntregasWebhook(c.id);
    expect(fim).toMatchObject({ status: 'falhou', tentativas: 5, proximaTentativaEm: null });
    await vencer();
    expect(await despacharWebhooks(c.id, { enviar: fn })).toBe(0);
    expect(envios).toHaveLength(5);

    const bom = coletor(ok);
    const outra = await novaConta();
    expect(await reenviarEntrega(outra.id, fim.id, bom.fn)).toBeNull();
    expect(await reenviarEntrega(c.id, fim.id, bom.fn)).toMatchObject({ status: 'entregue', httpStatus: 200, tentativas: 1 });
    expect(bom.envios).toHaveLength(1);
    expect(bom.envios[0].corpo).toBe(envios[0].corpo);
  });
});

describe('isolamento entre Empresas', () => {
  it('RLS nega leitura e escrita cruzadas nas tabelas novas', async () => {
    const [a, b] = [await novaConta(), await novaConta()];
    const dominio = await adicionarDominio(a.id, { dominio: 'loja-a.com.br', ambiente: 'live' });
    const w = await criarWebhook(a.id, { url: 'https://loja-a.com.br/h', eventos: ['job.done'], ambiente: 'live' });
    if (!w.ok) throw new Error(w.erro);
    const [chave] = await listarChavesApi(a.id);

    expect(await listarDominios(b.id)).toEqual([]);
    expect(await removerDominio(b.id, dominio.id)).toBe(false);
    expect(await listarWebhooks(b.id)).toEqual([]);
    expect(await removerWebhook(b.id, w.webhook.id)).toBe(false);
    expect(await rotacionarSegredoWebhook(b.id, w.webhook.id)).toBeNull();
    expect(await revogarChaveApi(b.id, chave.id)).toBe(false);
    expect(await verificarDominio(b.id, dominio.id, async () => [])).toBeNull();

    // Sem app.empresa_id a conexao do app nao ve linha nenhuma.
    const app = getSqlApp();
    for (const t of ['empresa_chaves_api', 'empresa_dominios', 'empresa_api_uso', 'empresa_webhooks', 'empresa_webhook_entregas']) {
      expect(await app`SELECT 1 FROM ${app(t)} LIMIT 1`, t).toHaveLength(0);
    }

    const { nome, valor } = registroTxtDominio(dominio);
    expect((await verificarDominio(a.id, dominio.id, async () => [['outro']]))?.verificadoEm).toBeNull();
    const consultados: string[] = [];
    const ok = await verificarDominio(a.id, dominio.id, async (n) => (consultados.push(n), [[valor.slice(0, 10), valor.slice(10)]]));
    expect(ok?.verificadoEm).toBeTruthy();
    expect(consultados).toEqual([nome]);
  });
});
