import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
import { getSqlOwner, closeAll } from '@provotica/db';

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = Number(process.env.TEST_SERVER_PORT);
if (!PORT) {
  throw new Error('Servidor de teste nao iniciado: rode os testes pelo vitest do apps/web (o globalSetup sobe o servidor).');
}

const BASE_URL = `http://127.0.0.1:${PORT}`;

// Registro de entidades criadas para limpeza
const createdUserIds: string[] = [];
const createdLojaIds: string[] = [];
const createdSlugs: string[] = [];
const createdEmails: string[] = [];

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
  } = {},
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

const chromeExiste = fs.existsSync(CHROME_PATH);

describe('Fase 5: Testes no Navegador Real (Chrome/Puppeteer - Lupa6)', () => {
  if (!chromeExiste) {
    console.warn(`[Lupa6] Google Chrome nao encontrado em "${CHROME_PATH}". Pulando testes de navegador.`);
    it.skip('Chrome real nao encontrado', () => {});
    return;
  }

  let browser: Browser | null = null;
  let page: Page;

  const sufixo = gerarSufixo();
  const slug = `otica-bill-ui-${sufixo}`;
  const email = `dono-bill-ui-${sufixo}@example.com`;
  const nomeLoja = `Ótica Visual Cobrança ${sufixo}`;
  let cookiesLoja = '';
  let idLoja = '';
  let idUser = '';

  beforeAll(async () => {
    createdSlugs.push(slug);
    createdEmails.push(email);

    // 1. Cadastra loja para obter sessao real
    const resCad = await requisitar('/api/cadastro', {
      method: 'POST',
      body: {
        nome: 'Dono Interface Cobranca',
        nomeLoja,
        email,
        senha: 'SenhaSegura123!',
        whatsapp: '11988889999',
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

    // 2. Inicia o Puppeteer com Chrome real sem matar processos externos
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
    page.on('pageerror', (err: any) => console.error('[BROWSER PAGEERROR]', err?.message));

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
        try { await sqlOwner`DELETE FROM creditos_movimentos WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
        try { await sqlOwner`DELETE FROM reembolso_pedidos WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
        try { await sqlOwner`DELETE FROM avisos WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
        try { await sqlOwner`DELETE FROM emails_saida WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
        try { await sqlOwner`DELETE FROM cobrancas WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
        try { await sqlOwner`DELETE FROM assinaturas WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
        try { await sqlOwner`DELETE FROM lojas WHERE id IN ${sqlOwner(createdLojaIds)}`; } catch {}
      }
      if (createdSlugs.length > 0) {
        try { await sqlOwner`DELETE FROM slugs_bloqueados WHERE slug IN ${sqlOwner(createdSlugs)}`; } catch {}
        try { await sqlOwner`DELETE FROM lojas WHERE slug IN ${sqlOwner(createdSlugs)}`; } catch {}
      }
      if (createdUserIds.length > 0) {
        try { await sqlOwner`DELETE FROM neon_auth.session WHERE "userId" IN ${sqlOwner(createdUserIds)}`; } catch {}
        try { await sqlOwner`DELETE FROM neon_auth.account WHERE "userId" IN ${sqlOwner(createdUserIds)}`; } catch {}
        try { await sqlOwner`DELETE FROM neon_auth."user" WHERE id IN ${sqlOwner(createdUserIds)}`; } catch {}
      }
      if (createdEmails.length > 0) {
        try { await sqlOwner`DELETE FROM neon_auth."user" WHERE email IN ${sqlOwner(createdEmails)}`; } catch {}
      }
    } catch (err) {
      console.error('Erro no teardown do banco:', err);
    } finally {
      await closeAll();
    }
  }, 30000);

  it('Tela /painel/contratar em 390 px: sem estouro de largura, QR visivel e botao de simulacao presente em modo teste', async () => {
    const urlContratar = `http://app.localhost:${PORT}/painel/contratar`;
    await page.goto(urlContratar, { waitUntil: 'networkidle0', timeout: 45000 });

    // 1. Verifica scrollWidth do documento <= 390 px
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth, 'scrollWidth em /painel/contratar deve ser <= 390 px').toBeLessThanOrEqual(390);

    // 2. Nenhum elemento estourando largura horizontal (> 390.5 px)
    const violacoesLargura = await page.evaluate(() => {
      const violacoes: string[] = [];
      const todos = document.querySelectorAll('*');
      for (const el of todos) {
        const rect = el.getBoundingClientRect();
        const rolagem = el.closest('.pn-tabela-rolar');
        if (rect.right > 390.5 && (!rolagem || rolagem.getBoundingClientRect().right > 390.5)) {
          violacoes.push(`${el.tagName}.${el.className} (right: ${rect.right})`);
        }
      }
      return violacoes;
    });
    expect(violacoesLargura, 'Nenhum elemento deve estourar a largura de 390 px na tela de contratar').toEqual([]);

    // 3. Verifica presenca do QR Code (ou seletor de Pix que gera o QR Code)
    // Se o QR estiver imediatamente visivel ou apos selecionar Pix:
    const temQrOuOpcaoPix = await page.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll('img'));
      const temImgQr = imgs.some((img) => img.alt?.toLowerCase().includes('qr') || img.src?.startsWith('data:image'));
      const temTextoPix = document.body.innerText.toLowerCase().includes('pix');
      return temImgQr || temTextoPix;
    });
    expect(temQrOuOpcaoPix, 'Opcao de pagamento Pix ou QR Code deve estar visivel').toBe(true);

    // 4. Verifica presenca do botao de simulacao de pagamento em modo teste
    const temBotaoSimulacao = await page.evaluate(() => {
      const texto = document.body.innerText.toLowerCase();
      return texto.includes('simular') || !!document.querySelector('[data-teste="simular-pagamento"], button[id*="simular"]');
    });
    expect(temBotaoSimulacao, 'Botao de simulacao de pagamento deve estar presente em modo teste').toBe(true);
  });

  it('Tela /painel/plano-e-cobranca em 390 px: sem estouro de largura, informacoes de saldo, planos e politica de reembolso visiveis', async () => {
    const urlPlano = `http://app.localhost:${PORT}/painel/plano-e-cobranca`;
    await page.goto(urlPlano, { waitUntil: 'networkidle0', timeout: 45000 });

    // 1. Verifica scrollWidth do documento <= 390 px
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth, 'scrollWidth em /painel/plano-e-cobranca deve ser <= 390 px').toBeLessThanOrEqual(390);

    // 2. Nenhum elemento estourando largura horizontal (> 390.5 px)
    const violacoesLargura = await page.evaluate(() => {
      const violacoes: string[] = [];
      const todos = document.querySelectorAll('*');
      for (const el of todos) {
        const rect = el.getBoundingClientRect();
        const rolagem = el.closest('.pn-tabela-rolar');
        if (rect.right > 390.5 && (!rolagem || rolagem.getBoundingClientRect().right > 390.5)) {
          violacoes.push(`${el.tagName}.${el.className} (right: ${rect.right})`);
        }
      }
      return violacoes;
    });
    expect(violacoesLargura, 'Nenhum elemento deve estourar a largura de 390 px na tela de plano e cobranca').toEqual([]);

    // 3. Verifica presenca dos textos-chave da tela (politica de reembolso, creditos, packs)
    const conteudo = await page.evaluate(() => document.body.innerText);
    expect(conteudo).toContain('Reembolso');
    expect(conteudo.toLowerCase()).toContain('crédito');
  });

  it('seleciona o anual no celular, gera Pix e abre o painel com o saldo real', async () => {
    await page.goto(`http://app.localhost:${PORT}/painel/contratar`, { waitUntil: 'networkidle0' });
    await page.locator('::-p-text(Anual (12 pelo preço de 10))').click();
    await page.waitForFunction(() => document.getElementById('resumo-contratar')?.parentElement?.innerText.includes('1299,00'));
    await page.locator('::-p-aria(Pagar com Pix)').click();
    await page.waitForSelector('#codigo-pix-input', { visible: true });
    expect(await page.$eval('#codigo-pix-input', (el) => (el as HTMLTextAreaElement).value)).not.toBe('');
    const [simulacao] = await Promise.all([
      page.waitForResponse((res) => new URL(res.url()).pathname === '/api/billing/dev/simular-pagamento'),
      page.click('#btn-simular-pagamento'),
    ]);
    expect(simulacao.status()).toBe(200);
    await page.waitForFunction(() => location.pathname === '/painel' && document.querySelector('main h1')?.textContent?.startsWith('Olá,'));
    expect(await page.$eval('main h1', (el) => el.textContent)).toBe(`Olá, ${nomeLoja}`);
    expect(await page.$eval('.pn-grade-numeros dd', (el) => el.textContent)).toBe('10');
    expect(await page.$eval('a[rel="noreferrer"]', (el) => el.getAttribute('href'))).toBe(`http://${slug}.localhost:3000`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(`http://app.localhost:${PORT}/painel/plano-e-cobranca`, { waitUntil: 'networkidle0' });
    expect(await page.$eval('main', (el) => el.innerText)).toContain('Vitrine anual');
    expect(await page.$eval('.pn-tabela tbody', (el) => el.textContent)).toContain('Paga');
    page.once('dialog', (dialog) => void dialog.accept());
    await page.locator('::-p-aria(Mudar para o mensal)').click();
    await page.waitForFunction(() => document.querySelector('main')?.innerText.includes('Alteração agendada para Vitrine mensal'));
    expect(await page.$eval('.pn-destaque h2', (el) => el.textContent)).toBe('Vitrine anual');
  });
});
