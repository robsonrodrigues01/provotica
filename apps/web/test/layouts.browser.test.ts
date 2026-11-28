import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
import { getSqlOwner, closeAll } from '@provotica/db';
import { LAYOUTS } from '@provotica/shared';
import { liberarLojaParaTeste } from './helpers/assinatura';

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = Number(process.env.TEST_SERVER_PORT);
if (!PORT) {
  throw new Error(
    'Servidor de teste nao iniciado: rode os testes pelo vitest do apps/web (o globalSetup sobe o servidor).'
  );
}

const BASE_URL = `http://127.0.0.1:${PORT}`;

const createdUserIds: string[] = [];
const createdLojaIds: string[] = [];
const createdSlugs: string[] = [];
const createdEmails: string[] = [];
const chavesParaLimpar: string[] = [];

const JPEG_VALIDO = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
]);
const PNG_VALIDO = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01,
]);

function gerarSufixo(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).substring(2, 6)}`;
}

async function requisitar(
  caminho: string,
  opcoes: {
    method?: string;
    host?: string;
    body?: any;
    headers?: Record<string, string>;
    cookies?: string;
  } = {}
): Promise<Response> {
  const host = opcoes.host || `app.localhost:${PORT}`;
  const url = `${BASE_URL}${caminho}`;
  const headers: Record<string, string> = {
    Host: host,
    'x-forwarded-host': host,
    Origin: 'http://app.localhost:3000',
    ...(opcoes.headers || {}),
  };

  if (opcoes.cookies) {
    headers['cookie'] = opcoes.cookies;
  }

  let body = opcoes.body;
  if (body && typeof body === 'object') {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(body);
  }

  return fetch(url, {
    method: opcoes.method || 'GET',
    headers,
    body,
    redirect: 'manual',
  });
}

function extrairCookies(res: Response): string {
  const getSetCookie = (res.headers as any).getSetCookie?.();
  if (Array.isArray(getSetCookie) && getSetCookie.length > 0) {
    return getSetCookie.map((c: string) => c.split(';')[0]).join('; ');
  }
  const sc = res.headers.get('set-cookie');
  if (sc) {
    return sc.split(';')[0];
  }
  return '';
}

async function realizarUploadHttp(
  cookies: string,
  finalidade: 'foto_frente' | 'foto_lado' | 'foto_extra' | 'glb' | 'logo',
  contentType: string,
  conteudo: Buffer
): Promise<string> {
  const resSol = await requisitar('/api/upload/solicitar', {
    method: 'POST',
    cookies,
    body: {
      finalidade,
      contentType,
      tamanho: conteudo.length,
    },
  });
  expect(resSol.status).toBe(200);
  const dataSol = await resSol.json();
  const chave = dataSol.chave;
  const uploadUrl = dataSol.upload.url;
  chavesParaLimpar.push(chave);

  const urlCompleta = uploadUrl.startsWith('http')
    ? uploadUrl
    : `${BASE_URL}${uploadUrl}`;
  const resPut = await fetch(urlCompleta, {
    method: 'PUT',
    headers: {
      Host: `app.localhost:${PORT}`,
      'content-type': contentType,
    },
    body: new Uint8Array(conteudo),
  });
  expect(resPut.status).toBe(200);

  return chave;
}

const chromeExiste = fs.existsSync(CHROME_PATH);

describe('Fase 6: layouts.browser.test.ts - Testes no Navegador Real (Chrome/Puppeteer)', () => {
  if (!chromeExiste) {
    console.warn(
      `[Previa] Google Chrome nao encontrado em "${CHROME_PATH}". Pulando testes de navegador.`
    );
    it.skip('Chrome real nao encontrado', () => {});
    return;
  }

  let browser: Browser | null = null;
  let page: Page;

  const sufixo = gerarSufixo();
  const slug = `otica-lay-ui-${sufixo}`;
  const email = `dono-lay-ui-${sufixo}@example.com`;
  const nomeLoja = `Ótica Layouts Browser ${sufixo}`;
  const nomeProduto = `Armação Estilo ${sufixo}`;

  let cookiesLoja = '';
  let idLoja = '';
  let idUser = '';
  let idProduto = '';

  beforeAll(async () => {
    createdSlugs.push(slug);
    createdEmails.push(email);

    // 1. Cadastra a loja
    const resCad = await requisitar('/api/cadastro', {
      method: 'POST',
      body: {
        nome: 'Dono Interface Layouts',
        nomeLoja,
        email,
        senha: 'SenhaSegura123!',
        whatsapp: '11988886666',
        slug,
        plano: 'vitrine',
      },
    });
    expect(resCad.status).toBeOneOf([200, 201]);
    cookiesLoja = extrairCookies(resCad);
    expect(cookiesLoja).toBeTruthy();

    const sqlOwner = getSqlOwner();
    const users = await sqlOwner`SELECT id FROM neon_auth."user" WHERE email = ${email}`;
    idUser = users[0].id;
    createdUserIds.push(idUser);

    const lojas = await sqlOwner`SELECT id FROM lojas WHERE dono_user_id = ${idUser}`;
    idLoja = lojas[0].id;
    createdLojaIds.push(idLoja);

    // 2. Libera a loja para teste
    await liberarLojaParaTeste(sqlOwner, idLoja);

    // 3. Cadastra produto para testes na home e na página do produto
    const chaveFrente = await realizarUploadHttp(cookiesLoja, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
    const chaveLado = await realizarUploadHttp(cookiesLoja, 'foto_lado', 'image/png', PNG_VALIDO);

    const resProd = await requisitar('/api/produtos', {
      method: 'POST',
      cookies: cookiesLoja,
      body: {
        marca: 'Ray-Ban',
        nome: nomeProduto,
        tipo: 'solar',
        publico: 'unissex',
        precoCentavos: 52000,
        corArmacao: 'Tartaruga',
        fotoFrenteChave: chaveFrente,
        fotoLadoChave: chaveLado,
      },
    });
    expect(resProd.status).toBe(201);
    const prodData = await resProd.json();
    idProduto = prodData.id;

    // 4. Inicia o Puppeteer com Chrome real
    browser = await puppeteer.launch({
      executablePath: CHROME_PATH,
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
      ],
    });

    page = await browser.newPage();
    page.on('pageerror', (err: any) =>
      console.error('[BROWSER PAGEERROR]', err?.message)
    );

    // Viewport mobile de 390 x 844 px (iPhone 12/13/14)
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });

    // Injeta cookies de sessao no dominio app.localhost
    const cookieParts = cookiesLoja.split('; ').map((part) => {
      const [name, ...val] = part.split('=');
      return {
        name: name.trim(),
        value: val.join('=').trim(),
        domain: 'app.localhost',
        path: '/',
        secure: name.trim().startsWith('__Secure-'),
      };
    });
    await page.setCookie(...cookieParts);
  }, 120000);

  afterAll(async () => {
    if (browser) {
      await browser.close().catch(() => {});
    }

    try {
      const sqlOwner = getSqlOwner();
      if (createdLojaIds.length > 0) {
        await sqlOwner`DELETE FROM slugs_bloqueados WHERE loja_id IN ${sqlOwner(createdLojaIds)}`;
        await sqlOwner`DELETE FROM configuracoes_loja WHERE loja_id IN ${sqlOwner(createdLojaIds)}`;
        await sqlOwner`DELETE FROM produto_fotos WHERE loja_id IN ${sqlOwner(createdLojaIds)}`;
        await sqlOwner`DELETE FROM produtos WHERE loja_id IN ${sqlOwner(createdLojaIds)}`;
        await sqlOwner`DELETE FROM assinaturas WHERE loja_id IN ${sqlOwner(createdLojaIds)}`;
        await sqlOwner`DELETE FROM lojas WHERE id IN ${sqlOwner(createdLojaIds)}`;
      }

      if (createdSlugs.length > 0) {
        await sqlOwner`DELETE FROM slugs_bloqueados WHERE slug IN ${sqlOwner(createdSlugs)}`;
        await sqlOwner`DELETE FROM configuracoes_loja WHERE loja_id IN (SELECT id FROM lojas WHERE slug IN ${sqlOwner(createdSlugs)})`;
        await sqlOwner`DELETE FROM lojas WHERE slug IN ${sqlOwner(createdSlugs)}`;
      }

      if (createdUserIds.length > 0) {
        try {
          await sqlOwner`DELETE FROM neon_auth.session WHERE "userId" IN ${sqlOwner(createdUserIds)}`;
        } catch {}
        try {
          await sqlOwner`DELETE FROM neon_auth.account WHERE "userId" IN ${sqlOwner(createdUserIds)}`;
        } catch {}
        try {
          await sqlOwner`DELETE FROM neon_auth."user" WHERE id IN ${sqlOwner(createdUserIds)}`;
        } catch {}
      }

      if (createdEmails.length > 0) {
        try {
          await sqlOwner`DELETE FROM neon_auth."user" WHERE email IN ${sqlOwner(createdEmails)}`;
        } catch {}
      }
    } catch (err) {
      console.error('Erro no teardown do banco em layouts.browser.test.ts:', err);
    } finally {
      await closeAll();
    }
  }, 30000);

  it('nas configurações em 390 px as 10 prévias aparecem sem rolagem horizontal, escolher outro layout marca o radio, salvar funciona e a vitrine pública atualiza', async () => {
    const urlConfiguracoes = `http://app.localhost:${PORT}/painel/configuracoes`;
    await page.goto(urlConfiguracoes, { waitUntil: 'networkidle0', timeout: 45000 });

    // 1. Verifica scrollWidth do documento <= 390 px nas configuracoes
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth, 'scrollWidth em /painel/configuracoes deve ser <= 390 px').toBeLessThanOrEqual(390);

    // 2. Confere que as 10 opções com role="radio" e suas prévias existem
    const totalRadios = await page.$$eval('[role="radio"]', (els) => els.length);
    expect(totalRadios, 'Devem existir exatamente 10 opções de layout no radiogroup').toBe(10);

    const totalPrevias = await page.$$eval('.seletor-layout-preview-frame', (els) => els.length);
    expect(totalPrevias, 'Devem existir 10 prévias').toBe(10);

    // 3. Escolhe o layout 'moderno'
    await page.click('[role="radio"][data-layout-id="moderno"]');

    const marcado = await page.$eval(
      '[role="radio"][data-layout-id="moderno"]',
      (el) => el.getAttribute('aria-checked')
    );
    expect(marcado, 'Layout moderno deve estar marcado com aria-checked="true"').toBe('true');

    // 4. Salva as configurações
    await page.click('button[type="submit"]');

    // Aguarda o alerta de sucesso
    await page.waitForSelector('.alert-success', { timeout: 15000 });
    const textoSucesso = await page.$eval('.alert-success', (el) => el.textContent);
    expect(textoSucesso).toContain('Configurações salvas');

    // 5. Confere a vitrine pública em slug.localhost
    const urlVitrine = `http://${slug}.localhost:${PORT}/`;
    await page.goto(urlVitrine, { waitUntil: 'networkidle0', timeout: 45000 });

    const layoutNoDom = await page.$eval('.cat', (el) => el.getAttribute('data-layout'));
    expect(layoutNoDom, 'Vitrine pública deve estar usando data-layout="moderno"').toBe('moderno');
  });

  it('encaminha o cadastro antigo para Armações e mantém a edição disponível', async () => {
    const painel = `http://app.localhost:${PORT}/painel`;
    await page.goto(`${painel}/produtos/novo`, { waitUntil: 'networkidle0' });
    expect(new URL(page.url()).pathname).toBe('/painel/armacoes');

    await page.goto(`${painel}/produtos/${idProduto}/editar`, { waitUntil: 'networkidle0' });
    expect(await page.$eval('main h1', (el) => el.textContent)).toBe('Editar armação');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const nomeEditado = `${nomeProduto} revisada`;
    await page.locator('#campo-nome').fill(nomeEditado);
    const [resposta] = await Promise.all([
      page.waitForResponse((res) => res.request().method() === 'PATCH' && new URL(res.url()).pathname === `/api/produtos/${idProduto}`),
      page.click('main button[type="submit"]'),
    ]);
    expect(resposta.status()).toBe(200);
    await page.waitForFunction((nome) => location.pathname === '/painel/armacoes' && document.querySelector('main')?.innerText.includes(nome), {}, nomeEditado);
  });

  for (const layoutId of LAYOUTS) {
    it(`em 390 px o catálogo público com o layout "${layoutId}" tem scrollWidth <= 390 na home e no produto`, async () => {
      // 1. Altera o layout no banco para o teste direto
      const sqlOwner = getSqlOwner();
      await sqlOwner`
        UPDATE configuracoes_loja
        SET layout = ${layoutId}
        WHERE loja_id = ${idLoja}
      `;

      // 2. Testa home pública do catálogo
      const urlHome = `http://${slug}.localhost:${PORT}/`;
      await page.goto(urlHome, { waitUntil: 'networkidle0', timeout: 30000 });

      const layoutAplicadoHome = await page.$eval('.cat', (el) => el.getAttribute('data-layout'));
      expect(layoutAplicadoHome).toBe(layoutId);

      const scrollWidthHome = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(
        scrollWidthHome,
        `Home com layout "${layoutId}" em 390 px deve ter scrollWidth <= 390 (foi ${scrollWidthHome})`
      ).toBeLessThanOrEqual(390);

      // 3. Testa página de produto individual
      const urlProduto = `http://${slug}.localhost:${PORT}/p/${idProduto}`;
      await page.goto(urlProduto, { waitUntil: 'networkidle0', timeout: 30000 });

      const layoutAplicadoProd = await page.$eval('.cat', (el) => el.getAttribute('data-layout'));
      expect(layoutAplicadoProd).toBe(layoutId);

      const scrollWidthProd = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(
        scrollWidthProd,
        `Produto com layout "${layoutId}" em 390 px deve ter scrollWidth <= 390 (foi ${scrollWidthProd})`
      ).toBeLessThanOrEqual(390);
    });
  }
});
