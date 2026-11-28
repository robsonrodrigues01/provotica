import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
import { getSqlOwner, closeAll } from '@provotica/db';
import { obterDiretorioLocal } from '@provotica/storage';
import { liberarLojaParaTeste } from './helpers/assinatura';

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const GLB_ORIGEM_PATH = '/Users/robsoncoffy/Library/Mobile Documents/com~apple~CloudDocs/Provótica/Modelos/ray-ban 1/armacao_bruto.glb';

const PORT = Number(process.env.TEST_SERVER_PORT);
if (!PORT) {
  throw new Error('Servidor de teste nao iniciado: rode os testes pelo vitest do apps/web (o globalSetup sobe o servidor).');
}
process.env.STORAGE_DRIVER = 'local';
const BASE_URL = `http://127.0.0.1:${PORT}`;

// Entidades criadas para limpeza completa ao final
const createdUserIds: string[] = [];
const createdLojaIds: string[] = [];
const createdSlugs: string[] = [];
const createdEmails: string[] = [];
const chavesParaLimpar: string[] = [];

// Buffers de teste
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

async function realizarUploadHttp(
  cookies: string,
  finalidade: 'foto_frente' | 'foto_lado' | 'foto_extra' | 'glb' | 'logo',
  contentType: string,
  conteudo: Buffer,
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

  const urlCompleta = uploadUrl.startsWith('http') ? uploadUrl : `${BASE_URL}${uploadUrl}`;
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
const glbExiste = fs.existsSync(GLB_ORIGEM_PATH);

describe('Catálogo Público no Navegador (Lupa4 Browser Test)', () => {
  if (!chromeExiste) {
    console.warn(`[Lupa4] Google Chrome nao encontrado em "${CHROME_PATH}". Pulando testes de navegador.`);
    it.skip('Chrome real nao encontrado', () => {});
    return;
  }

  let browser: Browser | null = null;
  let page: Page;

  const sufixo = gerarSufixo();
  const slug = `otica-browser-${sufixo}`;
  const email = `dono-browser-${sufixo}@example.com`;
  const nomeLoja = `Ótica Visual ${sufixo}`;
  let cookiesLoja = '';
  let idLoja = '';
  let idUser = '';

  let idProdGlb = '';
  let idProdSemGlb = '';
  let idProdGrau = '';

  const nomeProdGlb = `Aviator 3D ${sufixo}`;
  const nomeProdSemGlb = `Holbrook Preto ${sufixo}`;
  const nomeProdGrau = `Vogue Elegance ${sufixo}`;

  beforeAll(async () => {
    createdSlugs.push(slug);
    createdEmails.push(email);

    async function cadastrarComRetry(body: any, maxTentativas = 4) {
      for (let i = 0; i < maxTentativas; i++) {
        const res = await requisitar('/api/cadastro', {
          method: 'POST',
          body,
        });
        if (res.status === 429) {
          await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
          continue;
        }
        return res;
      }
      return await requisitar('/api/cadastro', { method: 'POST', body });
    }

    // 1. Cadastra loja
    const resCad = await cadastrarComRetry({
      nome: 'Lojista Visual',
      nomeLoja,
      email,
      senha: 'SenhaSegura123!',
      whatsapp: '11987654321',
      slug,
      plano: 'vitrine',
    });
    expect(resCad.status).toBeOneOf([200, 201]);
    cookiesLoja = extrairCookies(resCad);

    const sqlOwner = getSqlOwner();
    const users = await sqlOwner`SELECT id FROM neon_auth."user" WHERE email = ${email}`;
    idUser = users[0].id;
    createdUserIds.push(idUser);
    const lojas = await sqlOwner`SELECT id FROM lojas WHERE dono_user_id = ${idUser}`;
    idLoja = lojas[0].id;
    await liberarLojaParaTeste(sqlOwner, idLoja);
    createdLojaIds.push(idLoja);

    // 2. Cria produto com GLB (se arquivo GLB existir)
    if (glbExiste) {
      const glbBuffer = await readFile(GLB_ORIGEM_PATH);
      const chaveGlb = await realizarUploadHttp(cookiesLoja, 'glb', 'model/gltf-binary', glbBuffer);
      const chaveFrente1 = await realizarUploadHttp(cookiesLoja, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
      const chaveLado1 = await realizarUploadHttp(cookiesLoja, 'foto_lado', 'image/png', PNG_VALIDO);

      const resGlb = await requisitar('/api/produtos', {
        method: 'POST',
        cookies: cookiesLoja,
        body: {
          marca: 'Ray-Ban',
          nome: nomeProdGlb,
          tipo: 'solar',
          publico: 'unissex',
          precoCentavos: 75000,
          fotoFrenteChave: chaveFrente1,
          fotoLadoChave: chaveLado1,
          glbChave: chaveGlb,
        },
      });
      expect(resGlb.status).toBe(201);
      idProdGlb = (await resGlb.json()).id;
    } else {
      console.warn(`[Lupa4] GLB real nao encontrado em "${GLB_ORIGEM_PATH}".`);
    }

    // 3. Cria produto solar sem GLB (masculino)
    const chaveFrente2 = await realizarUploadHttp(cookiesLoja, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
    const chaveLado2 = await realizarUploadHttp(cookiesLoja, 'foto_lado', 'image/png', PNG_VALIDO);
    const resSemGlb = await requisitar('/api/produtos', {
      method: 'POST',
      cookies: cookiesLoja,
      body: {
        marca: 'Oakley',
        nome: nomeProdSemGlb,
        tipo: 'solar',
        publico: 'masculino',
        precoCentavos: 52000,
        fotoFrenteChave: chaveFrente2,
        fotoLadoChave: chaveLado2,
      },
    });
    expect(resSemGlb.status).toBe(201);
    idProdSemGlb = (await resSemGlb.json()).id;

    // 4. Cria produto grau sem GLB (feminino)
    const chaveFrente3 = await realizarUploadHttp(cookiesLoja, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
    const chaveLado3 = await realizarUploadHttp(cookiesLoja, 'foto_lado', 'image/png', PNG_VALIDO);
    const resGrau = await requisitar('/api/produtos', {
      method: 'POST',
      cookies: cookiesLoja,
      body: {
        marca: 'Vogue',
        nome: nomeProdGrau,
        tipo: 'armacao_grau',
        publico: 'feminino',
        precoCentavos: 39000,
        fotoFrenteChave: chaveFrente3,
        fotoLadoChave: chaveLado3,
      },
    });
    expect(resGrau.status).toBe(201);
    idProdGrau = (await resGrau.json()).id;

    // 5. Inicia Puppeteer com o Chrome real (sem matar processos de outros usuários)
    browser = await puppeteer.launch({
      executablePath: CHROME_PATH,
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--enable-webgl',
        '--ignore-gpu-blocklist',
      ],
    });

    page = await browser.newPage();
    page.on('console', (msg) => {
      const text = msg.text();
      if (text.includes('Falha') || text.includes('Error') || text.includes('CORS') || text.includes('model-viewer') || text.includes('Erro')) {
        console.log('[BROWSER CONSOLE]', msg.type(), text);
      }
    });
    page.on('pageerror', (err) => console.error('[BROWSER PAGEERROR]', (err as Error).message));
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  }, 120000);

  afterAll(async () => {
    // Fecha apenas a instancia do navegador que foi aberta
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
        await sqlOwner`DELETE FROM lojas WHERE id IN ${sqlOwner(createdLojaIds)}`;
      }
      if (createdSlugs.length > 0) {
        await sqlOwner`DELETE FROM slugs_bloqueados WHERE slug IN ${sqlOwner(createdSlugs)}`;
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
      console.error('Erro no teardown do banco:', err);
    } finally {
      await closeAll();
    }

    try {
      const dirLocal = obterDiretorioLocal();
      for (const chave of chavesParaLimpar) {
        const caminho = join(dirLocal, chave);
        await rm(caminho, { force: true }).catch(() => {});
      }
    } catch {}
  }, 30000);

  it('Verifica os 3 layouts (classico, moderno, minimalista): scrollWidth <= 390 e nenhum elemento estourando largura', async () => {
    const layouts = ['classico', 'moderno', 'minimalista'] as const;

    for (const layout of layouts) {
      // Ajusta layout via API de configuracoes
      const resConf = await requisitar('/api/configuracoes', {
        method: 'PUT',
        cookies: cookiesLoja,
        body: { layout },
      });
      expect(resConf.status).toBe(200);

      // Abre no navegador com viewport 390x844
      await page.goto(`http://${slug}.localhost:${PORT}/`, { waitUntil: 'networkidle0', timeout: 45000 });
      await page.waitForSelector('.cat-grade', { timeout: 20000 });

      // Confere document.documentElement.scrollWidth <= 390
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidth, `Layout ${layout} deve ter scrollWidth <= 390`).toBeLessThanOrEqual(390);

      // Confere que nenhum elemento tem bounding box alem de 390 px
      const elementosEstourados = await page.evaluate(() => {
        const violacoes: string[] = [];
        const todos = document.querySelectorAll('*');
        for (const el of todos) {
          const rect = el.getBoundingClientRect();
          // Tolerancia de 0.5px para subpixel rendering
          if (rect.right > 390.5) {
            violacoes.push(`${el.tagName}.${el.className} (right: ${rect.right})`);
          }
        }
        return violacoes.slice(0, 5);
      });
      expect(elementosEstourados, `Layout ${layout} nao deve ter elementos estourando largura`).toEqual([]);
    }
  });

  it('Digitar na busca filtra os cards e limpar restaura', async () => {
    await page.goto(`http://${slug}.localhost:${PORT}/`, { waitUntil: 'networkidle0', timeout: 45000 });
    await page.waitForSelector('.cat-busca-campo', { timeout: 20000 });

    const totalInicial = glbExiste ? 3 : 2;

    // Digita "Holbrook"
    await page.type('.cat-busca-campo', 'Holbrook');

    await page.waitForFunction(() => {
      const cards = document.querySelectorAll('.cat-card');
      return cards.length === 1 && (cards[0].textContent || '').includes('Holbrook');
    }, { timeout: 15000 });

    // Limpa a busca disparando o setter nativo do input
    await page.evaluate(() => {
      const input = document.querySelector('.cat-busca-campo') as HTMLInputElement;
      if (input) {
        const nativeSetter = Object.getOwnPropertyDescriptor(
          window.HTMLInputElement.prototype,
          'value'
        )?.set;
        if (nativeSetter) {
          nativeSetter.call(input, '');
        } else {
          input.value = '';
        }
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });

    // Confere que restaura todos os cards
    await page.waitForFunction((total) => {
      const cards = document.querySelectorAll('.cat-card');
      return cards.length === total;
    }, { timeout: 15000 }, totalInicial);
  });

  it('Filtro de tipo e de publico funcionam', async () => {
    await page.goto(`http://${slug}.localhost:${PORT}/`, { waitUntil: 'networkidle0', timeout: 45000 });
    await page.waitForSelector('.cat-grade', { timeout: 20000 });

    // Abre o painel de filtros se o resumo estiver visivel
    const resumo = await page.$('.cat-filtros-resumo');
    if (resumo) {
      await resumo.click();
    }

    // 1. Filtro de tipo: 'armacao_grau'
    await page.evaluate(() => {
      const selects = Array.from(document.querySelectorAll('.cat-select')) as HTMLSelectElement[];
      const selectTipo = selects.find((s) =>
        Array.from(s.options).some((o) => o.value === 'armacao_grau')
      );
      if (selectTipo) {
        selectTipo.value = 'armacao_grau';
        selectTipo.dispatchEvent(new Event('change', { bubbles: true }));
        return;
      }
      const chips = Array.from(document.querySelectorAll('.cat-chip')) as HTMLElement[];
      const chip = chips.find((c) => c.textContent?.toLowerCase().includes('grau'));
      if (chip) chip.click();
    });

    await page.waitForFunction(() => {
      const cards = document.querySelectorAll('.cat-card');
      return cards.length === 1 && (cards[0].textContent || '').includes('Vogue');
    }, { timeout: 15000 });

    // Limpa tipo
    await page.evaluate(() => {
      const selects = Array.from(document.querySelectorAll('.cat-select')) as HTMLSelectElement[];
      const selectTipo = selects.find((s) =>
        Array.from(s.options).some((o) => o.value === 'armacao_grau')
      );
      if (selectTipo) {
        selectTipo.value = '';
        selectTipo.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });

    // 2. Filtro de publico: 'masculino'
    await page.evaluate(() => {
      const selects = Array.from(document.querySelectorAll('.cat-select')) as HTMLSelectElement[];
      const selectPublico = selects.find((s) =>
        Array.from(s.options).some((o) => o.value === 'masculino')
      );
      if (selectPublico) {
        selectPublico.value = 'masculino';
        selectPublico.dispatchEvent(new Event('change', { bubbles: true }));
        return;
      }
      const chips = Array.from(document.querySelectorAll('.cat-chip')) as HTMLElement[];
      const chip = chips.find((c) => c.textContent?.toLowerCase().includes('masculino'));
      if (chip) chip.click();
    });

    await page.waitForFunction(() => {
      const cards = document.querySelectorAll('.cat-card');
      return cards.length === 1 && (cards[0].textContent || '').includes('Holbrook');
    }, { timeout: 15000 });
  });

  it('Favoritar um card persiste apos recarregar e NENHUMA requisicao de rede contem "favorit"', async () => {
    await page.goto(`http://${slug}.localhost:${PORT}/`, { waitUntil: 'networkidle0', timeout: 45000 });
    await page.waitForSelector('.cat-card', { timeout: 20000 });

    // Monitora requisicoes de rede
    const requestsComFavorit: string[] = [];
    const interceptor = (req: any) => {
      if (req.url().toLowerCase().includes('favorit')) {
        requestsComFavorit.push(req.url());
      }
    };
    page.on('request', interceptor);

    // Clica no botao de favorito do primeiro card
    await page.waitForSelector('.cat-fav', { timeout: 10000 });
    await page.click('.cat-fav');

    // Confere que o botao passou para aria-pressed="true"
    await page.waitForSelector('.cat-fav[aria-pressed="true"]', { timeout: 10000 });

    // Confere persistencia no localStorage com a chave provotica:favoritos:<slug>
    const favoritosNoStorage = await page.evaluate((s) => {
      return localStorage.getItem(`provotica:favoritos:${s}`);
    }, slug);
    expect(favoritosNoStorage, 'localStorage deve armazenar array de favoritos').toBeTruthy();

    // Recarrega a pagina
    await page.reload({ waitUntil: 'networkidle0', timeout: 30000 });
    await page.waitForSelector('.cat-card', { timeout: 20000 });

    // Confere que o estado do favorito continua persistido no DOM
    const continuaFavoritado = await page.$eval('.cat-fav', (el) => el.getAttribute('aria-pressed'));
    expect(continuaFavoritado).toBe('true');

    // Nenhuma requisicao de rede enviada para o servidor contem "favorit"
    expect(requestsComFavorit).toEqual([]);
    page.off('request', interceptor);
  });

  it('Compartilhar sem navigator.share copia o link e mostra "Link copiado"', async () => {
    // Abre a pagina do produto
    await page.goto(`http://${slug}.localhost:${PORT}/p/${idProdSemGlb}`, { waitUntil: 'networkidle0', timeout: 45000 });
    await page.waitForSelector('.btn-compartilhar', { timeout: 20000 });

    // Remove navigator.share tanto do prototype quanto da instancia e garante mock de clipboard
    await page.evaluate(() => {
      try {
        delete (Navigator.prototype as any).share;
      } catch {}
      try {
        Object.defineProperty(navigator, 'share', {
          value: undefined,
          configurable: true,
          writable: true,
        });
      } catch {}
      try {
        Object.defineProperty(navigator, 'clipboard', {
          value: {
            writeText: () => Promise.resolve(),
          },
          configurable: true,
          writable: true,
        });
      } catch {}
    });

    const btn = await page.$('.btn-compartilhar');
    expect(btn).not.toBeNull();
    await btn!.click();

    // Confere aviso visual 'Link copiado'
    await page.waitForFunction(() => {
      return document.body.textContent?.includes('Link copiado');
    }, { timeout: 15000 });
  });

  it('Pagina do produto com GLB: model-viewer carrega, scrollWidth <= 390 e barra .prod-quero fixa no rodape com "Quero este"', async () => {
    if (!glbExiste || !idProdGlb) {
      console.warn(`[Lupa4] GLB real nao disponivel. Pulando verificacao do visualizador 3D.`);
      return;
    }

    await page.goto(`http://${slug}.localhost:${PORT}/p/${idProdGlb}`, { waitUntil: 'networkidle0', timeout: 60000 });

    // Confere existencia de <model-viewer>
    await page.waitForSelector('model-viewer', { timeout: 30000 });

    // Aguarda o disparo do evento 'load' ou propriedade loaded ou data-loaded em ate 40 s
    await page.waitForFunction(() => {
      const viewer = document.querySelector('model-viewer') as any;
      return viewer && (viewer.loaded === true || viewer.hasAttribute('loaded') || viewer.hasAttribute('data-loaded'));
    }, { timeout: 40000 });

    // Confere scrollWidth <= 390
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(390);

    // Confere barra .prod-quero visivel e fixa no rodape (position fixed e bottom 0)
    const infoQuero = await page.evaluate(() => {
      const el = document.querySelector('.prod-quero') as HTMLElement | null;
      if (!el) return null;
      const cs = window.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      const link = el.querySelector('.prod-quero-botao, a') as HTMLAnchorElement | null;
      return {
        position: cs.position,
        bottom: cs.bottom,
        rectBottom: rect.bottom,
        texto: link?.textContent?.trim(),
        href: link?.href,
      };
    });

    expect(infoQuero, '.prod-quero deve existir').not.toBeNull();
    expect(infoQuero!.position).toBe('fixed');
    expect(infoQuero!.texto).toBe('Quero este');
    expect(infoQuero!.href).toContain('wa.me');
  });

  it('Pagina do produto sem GLB mostra galeria e nenhum model-viewer', async () => {
    await page.goto(`http://${slug}.localhost:${PORT}/p/${idProdSemGlb}`, { waitUntil: 'networkidle0', timeout: 45000 });
    await page.waitForSelector('.prod-galeria', { timeout: 20000 });

    const modelViewer = await page.$('model-viewer');
    expect(modelViewer, 'Nao deve conter model-viewer quando produto nao possui GLB').toBeNull();
  });

  it('abre uma armação e volta ao catálogo no mesmo endereço provisório', async () => {
    const catalogo = `/lojas/${slug}`;
    const produto = `${catalogo}/p/${idProdSemGlb}`;
    await page.setExtraHTTPHeaders({ 'x-forwarded-host': 'provotica.vercel.app' });
    try {
      expect((await page.goto(`${BASE_URL}${catalogo}`, { waitUntil: 'domcontentloaded' }))?.status()).toBe(200);
      await Promise.all([
        page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
        page.click(`a[href="${produto}"]`),
      ]);
      expect(new URL(page.url()).pathname).toBe(produto);
      expect(await page.$eval('h1.prod-nome', (el) => el.textContent)).toContain(nomeProdSemGlb);
      await Promise.all([
        page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
        page.click('.prod-voltar'),
      ]);
      expect(new URL(page.url()).pathname).toBe(catalogo);
    } finally {
      await page.setExtraHTTPHeaders({});
    }
  });
});
