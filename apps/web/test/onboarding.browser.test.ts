import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
import { getSqlOwner, closeAll } from '@provotica/db';
import { liberarLojaParaTeste } from './helpers/assinatura';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = Number(process.env.TEST_SERVER_PORT);
if (!PORT) throw new Error('Rode pelo vitest do apps/web (o globalSetup sobe o servidor).');

const sufixo = Date.now().toString(36);
const slug = `otica-onb-${sufixo}`;
const slugNovo = `otica-onb-novo-${sufixo}`;
const slugOcupado = `otica-onb-ocup-${sufixo}`;
const emails = [`onb-${sufixo}@example.com`, `onb-ocup-${sufixo}@example.com`];

async function cadastrar(email: string, slugLoja: string) {
  const res = await fetch(`http://127.0.0.1:${PORT}/api/cadastro`, {
    method: 'POST',
    headers: {
      Host: `app.localhost:${PORT}`,
      'x-forwarded-host': `app.localhost:${PORT}`,
      Origin: 'http://app.localhost:3000',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ nome: 'Dono Onboarding', nomeLoja: `Ótica ${slugLoja}`, email, senha: 'SenhaForte123!', whatsapp: '11999990001', slug: slugLoja, plano: 'vitrine' }),
  });
  expect([200, 201]).toContain(res.status);
  return res.headers.getSetCookie().map((c) => c.split(';')[0]);
}

describe.skipIf(!fs.existsSync(CHROME))('Onboarding no navegador (servidor e banco reais)', () => {
  let browser: Browser;
  let page: Page;
  let lojaId = '';

  beforeAll(async () => {
    await cadastrar(emails[1], slugOcupado);
    const cookies = await cadastrar(emails[0], slug);
    const sql = getSqlOwner();
    const [loja] = await sql`SELECT l.id, u.id AS user_id FROM lojas l JOIN neon_auth."user" u ON u.id::text = l.dono_user_id WHERE u.email = ${emails[0]}`;
    lojaId = loja.id;
    await liberarLojaParaTeste(sql, lojaId);

    browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
    page = await browser.newPage();
    await page.setViewport({ width: 1200, height: 900 });
    // Sem o cookie de cache da sessão, para o servidor ler o e-mail confirmado do banco.
    await page.setCookie(
      ...cookies
        .filter((c) => !c.includes('session_data'))
        .map((c) => {
          const i = c.indexOf('=');
          const name = c.slice(0, i);
          return { name, value: c.slice(i + 1), domain: 'app.localhost', path: '/', secure: name.startsWith('__Secure-') };
        }),
    );
  }, 120000);

  afterAll(async () => {
    await browser?.close();
    const sql = getSqlOwner();
    const users = await sql`SELECT id FROM neon_auth."user" WHERE email IN ${sql(emails)}`;
    const ids = users.map((u) => String(u.id));
    if (ids.length) {
      const lojas = await sql`SELECT id FROM lojas WHERE dono_user_id IN ${sql(ids)}`;
      const lojaIds = lojas.map((l) => l.id);
      if (lojaIds.length) {
        for (const tabela of ['assinaturas', 'creditos_movimentos', 'configuracoes_loja', 'slugs_bloqueados']) {
          try { await sql`DELETE FROM ${sql(tabela)} WHERE loja_id IN ${sql(lojaIds)}`; } catch {}
        }
        try { await sql`DELETE FROM lojas WHERE id IN ${sql(lojaIds)}`; } catch {}
      }
      try { await sql`DELETE FROM neon_auth.session WHERE "userId" IN ${sql(ids)}`; } catch {}
      try { await sql`DELETE FROM neon_auth.account WHERE "userId" IN ${sql(ids)}`; } catch {}
      try { await sql`DELETE FROM neon_auth."user" WHERE id IN ${sql(ids)}`; } catch {}
    }
    await closeAll();
  }, 60000);

  const temTexto = (t: string) =>
    page.waitForFunction((x) => document.body.innerText.includes(x), { timeout: 60000 }, t);
  const clicar = async (texto: string) => {
    const seletor = `::-p-xpath(//button[normalize-space()="${texto}" and not(@disabled)])`;
    await (await page.waitForSelector(seletor, { timeout: 60000 }))!.click();
  };
  const digitar = async (seletor: string, valor: string) => {
    await page.click(seletor, { count: 3 });
    await page.keyboard.press('Backspace');
    await page.type(seletor, valor);
  };

  it('conclui os 4 passos, recusa endereços indisponíveis e volta com "Fazer depois"', async () => {
    await page.goto(`http://app.localhost:${PORT}/painel/onboarding`, { waitUntil: 'networkidle0', timeout: 120000 });
    await temTexto('Passo 1 de 4');
    await temTexto('ainda não foi confirmado');

    await getSqlOwner()`UPDATE neon_auth."user" SET "emailVerified" = true WHERE email = ${emails[0]}`;
    await page.reload({ waitUntil: 'networkidle0' });
    await temTexto('Passo 2 de 4');

    await digitar('#ob-slug', 'admin');
    await temTexto('reservado');
    await digitar('#ob-slug', slugOcupado);
    await temTexto('em uso');
    expect(await page.$eval('button[type="submit"]', (b) => (b as HTMLButtonElement).disabled)).toBe(true);
    await digitar('#ob-slug', slugNovo);
    await temTexto(`${slugNovo}.provotica.com.br está disponível`);
    await clicar('Continuar');
    await temTexto('Passo 3 de 4');

    await clicar('Fazer depois');
    await page.waitForFunction(() => location.pathname === '/painel', { timeout: 60000 });
    await page.goto(`http://app.localhost:${PORT}/painel/onboarding`, { waitUntil: 'networkidle0' });
    await temTexto('Passo 3 de 4');
    await temTexto('2 passos concluídos');

    await page.click('[data-layout-id="moderno"] h3');
    await digitar('#ob-whatsapp', '11988887777');
    await clicar('Continuar');
    await temTexto('Passo 4 de 4');
    await clicar('Publicar a loja');
    await temTexto('Sua loja está no ar');
    await temTexto('4 passos concluídos');

    const [salvo] = await getSqlOwner()`
      SELECT l.slug, l.whatsapp, c.layout, c.onboarding_estado->>'publicadaEm' AS publicada
      FROM lojas l JOIN configuracoes_loja c ON c.loja_id = l.id WHERE l.id = ${lojaId}
    `;
    expect(salvo).toMatchObject({ slug: slugNovo, whatsapp: '11988887777', layout: 'moderno' });
    expect(salvo.publicada).toBeTruthy();
  }, 240000);
});
