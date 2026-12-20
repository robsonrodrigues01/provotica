// Int-Fila ponta a ponta: servidor real, banco real (branch dev) e Chrome.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import {
  closeAll,
  criarEmpresaInterno,
  criarJob3d,
  getSqlOwner,
  listarAuditoriaInterna,
  listarBibliotecaEmpresa,
  obterJob3d,
  withEmpresa,
  type Job3d,
} from '@provotica/db';
import { chaveParaEmpresa, criarArmazenamento } from '@provotica/storage';
import { POSICOES_FOTO } from '@provotica/shared';
import { processarJob3d } from '../lib/jobs-3d';

const PORT = Number(process.env.TEST_SERVER_PORT);
if (!PORT) throw new Error('Servidor de teste nao iniciado (rode pelo vitest do apps/web).');
process.env.STORAGE_DRIVER = 'local';
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sufixo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const HOST = `app.localhost:${PORT}`;

function requisitar(caminho: string, cookies = '', body?: unknown) {
  return fetch(`http://127.0.0.1:${PORT}${caminho}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      Host: HOST,
      'x-forwarded-host': HOST,
      Origin: 'http://app.localhost:3000',
      'content-type': 'application/json',
      cookie: cookies,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'manual',
  });
}

const usuarios: { email: string; slug: string; id: string }[] = [];

async function cadastrar(rotulo: string) {
  const email = `${rotulo}-${sufixo}@example.com`;
  const slug = `${rotulo}-${sufixo}`;
  let res!: Response;
  for (let i = 0; i < 4; i++) {
    res = await requisitar('/api/cadastro', '', {
      nome: rotulo,
      nomeLoja: `Loja ${rotulo}`,
      email,
      senha: 'SenhaSegura123!',
      whatsapp: '11988887777',
      slug,
      plano: 'vitrine',
    });
    if (res.status !== 429) break;
    await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
  }
  expect([200, 201]).toContain(res.status);
  const [u] = await getSqlOwner()`SELECT id FROM neon_auth."user" WHERE email = ${email}`;
  usuarios.push({ email, slug, id: u.id });
  return { id: u.id as string, email, cookies: res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') };
}

describe('Int-Fila: fila de producao e revisao de qualidade', () => {
  let cookiesOperador = '';
  let cookiesMembro = '';
  let operadorId = '';
  let empresaId = '';
  let aprovar: Job3d;
  let reprovar: Job3d;
  let naFila: Job3d;

  const novoJob = async (nome: string, posicoes: readonly string[] = POSICOES_FOTO) => {
    const arm = criarArmazenamento('local');
    const foto = await readFile(path.join(process.cwd(), 'public', 'marketing', 'hero.jpg'));
    const fotos = [];
    for (const posicao of posicoes) {
      const chave = chaveParaEmpresa(empresaId, 'capturas', 'jpg');
      await arm.salvar(chave, foto, 'image/jpeg');
      fotos.push({ posicao, chave });
    }
    return criarJob3d(empresaId, {
      sku: `${nome}-${sufixo}`,
      nome: `${nome} ${sufixo}`,
      ficha: { marca: 'Marca', modelo: nome, material: 'acetato', frenteMm: 52, ponteMm: 18, hasteMm: 140 },
      fotos,
    });
  };

  beforeAll(async () => {
    const operador = await cadastrar('filaop');
    const membro = await cadastrar('filamembro');
    cookiesOperador = operador.cookies;
    cookiesMembro = membro.cookies;
    const [op] = await getSqlOwner()`
      INSERT INTO operadores_internos (user_id, email, nome)
      VALUES (${operador.id}, ${operador.email}, 'Operador Fila') RETURNING id`;
    operadorId = op.id;
    empresaId = (await criarEmpresaInterno(operadorId, { nome: `Empresa Fila ${sufixo}` })).id;
    await getSqlOwner()`
      INSERT INTO empresa_membros (empresa_id, user_id, email, nome, papel)
      VALUES (${empresaId}, ${membro.id}, ${membro.email}, 'Admin', 'admin')`;

    aprovar = await novoJob('Aprovar');
    reprovar = await novoJob('Reprovar');
    naFila = await novoJob('Parado');
    expect((await processarJob3d(empresaId, aprovar.id))?.status).toBe('review');
    expect((await processarJob3d(empresaId, reprovar.id))?.status).toBe('review');
  }, 180_000);

  afterAll(async () => {
    const sql = getSqlOwner();
    if (empresaId) await sql`DELETE FROM empresas WHERE id = ${empresaId}`;
    if (operadorId) {
      await sql`DELETE FROM auditoria_interna WHERE operador_id = ${operadorId}`;
      await sql`DELETE FROM operadores_internos WHERE id = ${operadorId}`;
    }
    for (const u of usuarios) {
      const [loja] = await sql`SELECT id FROM lojas WHERE dono_user_id = ${u.id}`;
      if (loja) {
        await sql`DELETE FROM slugs_bloqueados WHERE loja_id = ${loja.id}`;
        await sql`DELETE FROM configuracoes_loja WHERE loja_id = ${loja.id}`;
        await sql`DELETE FROM lojas WHERE id = ${loja.id}`.catch((e) => console.warn('loja de teste ficou:', e.message));
      }
      await sql`DELETE FROM neon_auth."user" WHERE id = ${u.id}`.catch((e) => console.warn('usuario ficou:', e.message));
    }
    await closeAll();
  }, 120_000);

  it('falha do motor leva a failed com motivo e emite job.failed', async () => {
    const job = await novoJob('SemFotos', ['frente']);
    const fim = await processarJob3d(empresaId, job.id);
    expect(fim?.status).toBe('failed');
    expect(fim?.motivoFalha).toMatch(/faltou/);
    const eventos = await withEmpresa(empresaId, (s) => s`SELECT tipo FROM eventos_job_3d WHERE job_id = ${job.id}`);
    expect(eventos.map((e) => e.tipo)).toEqual(['job.failed']);
    expect(await processarJob3d(empresaId, job.id)).toBeNull();
  });

  it('o banco rejeita transicao invalida e auto-aprovacao pela Empresa', async () => {
    const tentar = (id: string, status: string) =>
      withEmpresa(empresaId, (s) => s`UPDATE jobs_3d SET status = ${status}, motivo_falha = 'x' WHERE id = ${id}`);
    await expect(tentar(naFila.id, 'done')).rejects.toThrow(/job_3d_transicao_invalida/);
    await expect(tentar(aprovar.id, 'done')).rejects.toThrow(/job_3d_revisao_exclusiva_operador/);
    // mesmo forjando o GUC e o revisor, a conexao da Empresa nao passa
    await expect(
      withEmpresa(empresaId, async (s) => {
        await s`SELECT set_config('app.operador_interno_id', ${operadorId}, true)`;
        await s`UPDATE jobs_3d SET status = 'done', revisado_por = ${operadorId} WHERE id = ${aprovar.id}`;
      }),
    ).rejects.toThrow(/job_3d_revisao_exclusiva_operador/);
    await expect(
      getSqlOwner()`UPDATE jobs_3d SET status = 'done' WHERE id = ${aprovar.id}`,
    ).rejects.toThrow(/job_3d_revisao_exclusiva_operador/);
    expect(await listarBibliotecaEmpresa(empresaId)).toEqual([]);
  });

  it('HTTP: sem sessao 401, Membro da Empresa 403, payload incompleto 400', async () => {
    const url = `/api/interno/fila/${aprovar.id}`;
    const completo = { decisao: 'aprovar', checklist: { proporcao: true, cor: true, hastes: true, lentes: true } };
    expect((await requisitar('/api/interno/fila')).status).toBe(401);
    expect((await requisitar(url, '', completo)).status).toBe(401);
    expect((await requisitar('/api/interno/fila', cookiesMembro)).status).toBe(403);
    expect((await requisitar(url, cookiesMembro)).status).toBe(403);
    expect((await requisitar(url, cookiesMembro, completo)).status).toBe(403);
    expect((await requisitar('/interno/fila', cookiesMembro)).status).toBe(403);
    expect((await requisitar(url, cookiesOperador, { decisao: 'aprovar', checklist: { cor: true } })).status).toBe(400);
    expect((await requisitar(url, cookiesOperador, { decisao: 'reprovar', motivo: ' ' })).status).toBe(400);
    expect((await requisitar(`/api/interno/fila/${naFila.id}`, cookiesOperador, completo)).status).toBe(409);
    expect((await obterJob3d(empresaId, aprovar.id))?.status).toBe('review');

    const fila = await (await requisitar('/api/interno/fila', cookiesOperador)).json();
    expect(fila.kpis.aguardandoRevisao).toBeGreaterThanOrEqual(2);
    expect(fila.kpis.naFila).toBeGreaterThanOrEqual(1);
  });

  it.skipIf(!fs.existsSync(CHROME))('browser: revisa, aprova com checklist e reprova com motivo', async () => {
    const browser = await puppeteer.launch({
      executablePath: CHROME,
      headless: true,
      args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
    try {
      const page = await browser.newPage();
      await page.setViewport({ width: 1280, height: 900 });
      await browser.setCookie(
        ...cookiesOperador.split('; ').map((par) => {
          const i = par.indexOf('=');
          const name = par.slice(0, i);
          return {
            name,
            value: par.slice(i + 1),
            domain: 'app.localhost',
            path: '/',
            secure: name.startsWith('__Secure-'),
          };
        }),
      );
      await page.goto(`http://${HOST}/interno/fila`, { waitUntil: 'networkidle0', timeout: 90_000 });
      const texto = () => page.evaluate(() => document.body.innerText);
      for (const rotulo of ['Na fila', 'Em produção', 'Aguardando revisão', 'Reprovados hoje', 'Vence em']) {
        expect((await texto()).toLowerCase()).toContain(rotulo.toLowerCase());
      }

      const desabilitado = () => page.$eval('#aprovar', (b) => (b as HTMLButtonElement).disabled);
      await page.click(`tr[data-job="${aprovar.id}"] button`);
      await page.waitForSelector('model-viewer[data-loaded="true"]', { timeout: 60_000 });
      expect(await page.$$eval('.int-fotos img', (imgs) => imgs.filter((i) => (i as HTMLImageElement).naturalWidth > 0).length)).toBe(5);
      for (const item of ['proporcao', 'cor', 'hastes']) await page.click(`input[name="${item}"]`);
      expect(await desabilitado()).toBe(true);
      await page.click('input[name="lentes"]');
      expect(await desabilitado()).toBe(false);
      await page.click('#aprovar');
      await page.waitForFunction(() => document.body.innerText.includes('aprovado e entregue'));

      await page.click(`tr[data-job="${reprovar.id}"] button`);
      await page.waitForSelector('#reprovar');
      await page.click('#reprovar');
      await page.waitForFunction(() => document.body.innerText.includes('Informe o motivo'));
      expect((await obterJob3d(empresaId, reprovar.id))?.status).toBe('review');
      await page.type('#motivo', 'Haste torta');
      await page.click('#reprovar');
      await page.waitForFunction(() => document.body.innerText.includes('Modelo reprovado'));
    } finally {
      await browser.close();
    }

    expect((await listarBibliotecaEmpresa(empresaId)).map((j) => j.id)).toEqual([aprovar.id]);
    expect((await obterJob3d(empresaId, reprovar.id))?.motivoFalha).toBe('Haste torta');
    const eventos = await withEmpresa(
      empresaId,
      (s) => s`SELECT job_id, tipo, dados FROM eventos_job_3d WHERE job_id IN (${aprovar.id}, ${reprovar.id})`,
    );
    expect(Object.fromEntries(eventos.map((e) => [e.job_id, e.tipo]))).toEqual({
      [aprovar.id]: 'job.done',
      [reprovar.id]: 'job.failed',
    });
    expect(eventos.find((e) => e.job_id === aprovar.id)?.dados.glb_chave).toMatch(/^empresas\/.+\.glb$/);
    const [a] = await listarAuditoriaInterna(operadorId, { alvoId: aprovar.id });
    expect(a.acao).toBe('job3d.aprovar');
    expect(a.detalhes.sku).toBe(aprovar.sku);
  }, 180_000);
});
