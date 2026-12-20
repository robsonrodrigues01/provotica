import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import puppeteer, { type Browser } from 'puppeteer-core';
import { getSqlOwner, closeAll } from '@provotica/db';
import { obterDiretorioLocal } from '@provotica/storage';
import { PORTRAIT_PATH } from './helpers/fake-video';
import { liberarLojaParaTeste } from './helpers/assinatura';

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const GLB_ORIGEM_PATH =
  '/Users/robsoncoffy/Library/Mobile Documents/com~apple~CloudDocs/Provótica/Modelos/ray-ban 1/armacao_bruto.glb';
const FOTO_ROSTO_REPO = join(process.cwd(), 'public', 'marketing', 'hero.jpg');

/**
 * Gera um arquivo GLB (glTF 2.0 binário) mínimo válido com um triângulo 3D
 * para garantir que o teste de browser rode mesmo sem o GLB externo do iCloud.
 */
function criarGlbMinimoValido(): Buffer {
  const vertices = new Float32Array([
    -0.07, 0.0, 0.0,
     0.07, 0.0, 0.0,
     0.0,  0.04, 0.0,
  ]);
  const binRaw = Buffer.from(vertices.buffer);
  const binPad = (4 - (binRaw.length % 4)) % 4;
  const binChunkData = Buffer.concat([binRaw, Buffer.alloc(binPad)]);

  const gltf = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: 'ArmacaoTeste' }],
    meshes: [
      {
        primitives: [
          {
            attributes: { POSITION: 0 },
            material: 0,
          },
        ],
      },
    ],
    materials: [
      {
        pbrMetallicRoughness: {
          baseColorFactor: [0.05, 0.08, 0.25, 1.0],
          metallicFactor: 0.1,
          roughnessFactor: 0.5,
        },
      },
    ],
    buffers: [{ byteLength: binRaw.length }],
    bufferViews: [
      {
        buffer: 0,
        byteOffset: 0,
        byteLength: binRaw.length,
        target: 34962,
      },
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: 'VEC3',
        min: [-0.07, 0.0, 0.0],
        max: [0.07, 0.04, 0.0],
      },
    ],
  };

  const jsonRaw = Buffer.from(JSON.stringify(gltf), 'utf8');
  const jsonPad = (4 - (jsonRaw.length % 4)) % 4;
  const jsonChunkData = Buffer.concat([jsonRaw, Buffer.alloc(jsonPad, 0x20)]);

  const totalLength = 12 + 8 + jsonChunkData.length + 8 + binChunkData.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // "glTF"
  header.writeUInt32LE(2, 4); // version 2
  header.writeUInt32LE(totalLength, 8);

  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonChunkData.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4); // "JSON"

  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binChunkData.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4); // "BIN\0"

  return Buffer.concat([header, jsonHeader, jsonChunkData, binHeader, binChunkData]);
}

const PORT = Number(process.env.TEST_SERVER_PORT);
if (!PORT) {
  throw new Error(
    'Servidor de teste nao iniciado: rode os testes pelo vitest do apps/web (o globalSetup sobe o servidor).'
  );
}
process.env.STORAGE_DRIVER = 'local';
const BASE_URL = `http://127.0.0.1:${PORT}`;

function comTimeout<T>(promessa: Promise<T>, ms: number, rotulo: string): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeoutPromessa = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Timeout de ${ms}ms excedido na operacao: ${rotulo}`));
    }, ms);
  });
  return Promise.race([promessa, timeoutPromessa]).finally(() => {
    clearTimeout(timer);
  });
}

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

const TIPOS_EVENTO_ANONIMO = [
  'visita',
  'produto_visto',
  'prova_camera',
  'prova_foto',
  'quero_este',
  'favorito',
  'compartilhamento',
  'busca_sem_resultado',
];

function ehEventoAnonimo(url: string, method: string, postData?: string | null): boolean {
  try {
    if (method !== 'POST') return false;
    if (new URL(url).pathname !== '/api/eventos') return false;
    if (!postData) return true;
    if (postData.length > 1024) return false;
    const corpo = JSON.parse(postData);
    const chaves = Object.keys(corpo);
    if (!chaves.every((k) => ['tipo', 'produtoId', 'termo'].includes(k))) return false;
    return TIPOS_EVENTO_ANONIMO.includes(corpo.tipo);
  } catch {
    return false;
  }
}

const chromeExiste = fs.existsSync(CHROME_PATH);
const glbExiste = fs.existsSync(GLB_ORIGEM_PATH);
const FOTO_TESTE_PATH = fs.existsSync(PORTRAIT_PATH) ? PORTRAIT_PATH : FOTO_ROSTO_REPO;

describe('Modo Em Você 100% local no Catálogo da Loja', () => {
  if (!chromeExiste) {
    console.warn(`Google Chrome nao encontrado em "${CHROME_PATH}". Pulando testes.`);
    it.skip('Chrome real nao encontrado', () => {});
    return;
  }

  let browser: Browser | null = null;

  const sufixo = gerarSufixo();
  const slug = `otica-emvoce-${sufixo}`;
  const email = `dono-emvoce-${sufixo}@example.com`;
  const nomeLoja = `Ótica Em Você ${sufixo}`;
  let cookiesLoja = '';
  let idLoja = '';
  let idUser = '';

  const nomeCom3D1 = `Clássico Preto ${sufixo}`;
  const nomeCom3D2 = `Retrô Tartaruga ${sufixo}`;
  const nomeSem3D = `Esportivo Verde ${sufixo}`;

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

    const resCad = await cadastrarComRetry({
      nome: 'Lojista Em Você',
      nomeLoja,
      email,
      senha: 'SenhaSegura123!',
      whatsapp: '11988887777',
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

    const glbBuffer = glbExiste ? await readFile(GLB_ORIGEM_PATH) : criarGlbMinimoValido();

    // 1. Armação com 3D pronto (solar)
    const chaveGlb1 = await realizarUploadHttp(cookiesLoja, 'glb', 'model/gltf-binary', glbBuffer);
    const chaveFrente1 = await realizarUploadHttp(cookiesLoja, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
    const chaveLado1 = await realizarUploadHttp(cookiesLoja, 'foto_lado', 'image/png', PNG_VALIDO);
    const res1 = await requisitar('/api/produtos', {
      method: 'POST',
      cookies: cookiesLoja,
      body: {
        marca: 'Ray-Ban',
        nome: nomeCom3D1,
        tipo: 'solar',
        publico: 'unissex',
        precoCentavos: 28900,
        fotoFrenteChave: chaveFrente1,
        fotoLadoChave: chaveLado1,
        glbChave: chaveGlb1,
      },
    });
    expect(res1.status).toBe(201);

    // 2. Armação com 3D pronto (grau)
    const chaveGlb2 = await realizarUploadHttp(cookiesLoja, 'glb', 'model/gltf-binary', glbBuffer);
    const chaveFrente2 = await realizarUploadHttp(cookiesLoja, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
    const chaveLado2 = await realizarUploadHttp(cookiesLoja, 'foto_lado', 'image/png', PNG_VALIDO);
    const res2 = await requisitar('/api/produtos', {
      method: 'POST',
      cookies: cookiesLoja,
      body: {
        marca: 'Vogue',
        nome: nomeCom3D2,
        tipo: 'armacao_grau',
        publico: 'feminino',
        precoCentavos: 34900,
        fotoFrenteChave: chaveFrente2,
        fotoLadoChave: chaveLado2,
        glbChave: chaveGlb2,
      },
    });
    expect(res2.status).toBe(201);

    // 3. Armação sem 3D (somente fotos)
    const chaveFrente3 = await realizarUploadHttp(cookiesLoja, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
    const chaveLado3 = await realizarUploadHttp(cookiesLoja, 'foto_lado', 'image/png', PNG_VALIDO);
    const res3 = await requisitar('/api/produtos', {
      method: 'POST',
      cookies: cookiesLoja,
      body: {
        marca: 'Oakley',
        nome: nomeSem3D,
        tipo: 'solar',
        publico: 'masculino',
        precoCentavos: 37900,
        fotoFrenteChave: chaveFrente3,
        fotoLadoChave: chaveLado3,
      },
    });
    expect(res3.status).toBe(201);

    browser = await comTimeout(
      puppeteer.launch({
        executablePath: CHROME_PATH,
        headless: 'new' as any,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--use-fake-ui-for-media-stream',
          '--use-fake-device-for-media-stream',
          '--use-gl=angle',
          '--use-angle=swiftshader',
          '--enable-unsafe-swiftshader',
        ],
      }),
      25000,
      'puppeteer.launch'
    );

    const context = browser.defaultBrowserContext();
    await comTimeout(
      context.overridePermissions(`http://${slug}.localhost:${PORT}`, ['camera']),
      10000,
      'overridePermissions'
    );
  }, 120000);

  afterAll(async () => {
    try {
      if (browser) {
        await comTimeout(browser.close(), 10000, 'browser.close').catch(() => {});
        browser = null;
      }
    } catch {}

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

  it('Fluxo completo do Modo Em Você + privacidade estrita (0 bytes de foto enviados na rede)', async () => {
    const page = await comTimeout(browser!.newPage(), 10000, 'browser.newPage');
    try {
      await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });

      // Instrumentação de rede antes dos scripts da página
      await page.evaluateOnNewDocument(() => {
        (window as any).__redeLog = {
          fetchCalls: [] as { method: string; url: string; hasBody: boolean; bodySize: number }[],
          xhrCalls: [] as { method: string; url: string; hasBody: boolean; bodySize: number }[],
          beaconCalls: [] as { url: string; hasData: boolean; bodySize: number }[],
          wsCalls: [] as { url: string }[],
        };

        const origFetch = window.fetch;
        window.fetch = async function (input: RequestInfo | URL, init?: RequestInit) {
          const url =
            typeof input === 'string'
              ? input
              : input instanceof URL
              ? input.toString()
              : input.url;
          const method = (
            init?.method ||
            (typeof input === 'object' && 'method' in input ? input.method : 'GET')
          ).toUpperCase();
          const body = init?.body;
          const bodySize = body
            ? typeof body === 'string'
              ? body.length
              : body instanceof Blob
              ? body.size
              : 1
            : 0;
          (window as any).__redeLog.fetchCalls.push({
            method,
            url,
            hasBody: Boolean(body),
            bodySize,
          });
          return origFetch.apply(this, arguments as any);
        };

        const origOpen = XMLHttpRequest.prototype.open;
        const origSend = XMLHttpRequest.prototype.send;
        XMLHttpRequest.prototype.open = function (method: string, url: string | URL) {
          (this as any).__reqMethod = method.toUpperCase();
          (this as any).__reqUrl = url.toString();
          return origOpen.apply(this, arguments as any);
        };
        XMLHttpRequest.prototype.send = function (body?: Document | XMLHttpRequestBodyInit | null) {
          const bodySize = body
            ? typeof body === 'string'
              ? body.length
              : body instanceof Blob
              ? body.size
              : 1
            : 0;
          (window as any).__redeLog.xhrCalls.push({
            method: (this as any).__reqMethod || 'GET',
            url: (this as any).__reqUrl || '',
            hasBody: Boolean(body),
            bodySize,
          });
          return origSend.apply(this, arguments as any);
        };

        if (navigator.sendBeacon) {
          const origBeacon = navigator.sendBeacon;
          navigator.sendBeacon = function (url: string | URL, data?: BodyInit | null) {
            const bodySize = data
              ? typeof data === 'string'
                ? data.length
                : data instanceof Blob
                ? data.size
                : 1
              : 0;
            (window as any).__redeLog.beaconCalls.push({
              url: url.toString(),
              hasData: Boolean(data),
              bodySize,
            });
            return origBeacon.apply(this, arguments as any);
          };
        }

        const origWS = window.WebSocket;
        (window as any).WebSocket = function (url: string | URL, protocols?: string | string[]) {
          const ws = new origWS(url, protocols);
          const urlStr = url.toString();
          if (!urlStr.includes('_next/hmr') && !urlStr.includes('webpack-hmr')) {
            (window as any).__redeLog.wsCalls.push({ url: urlStr });
          }
          return ws;
        };
      });

      const browserRequests: { url: string; method: string; postData?: string }[] = [];
      const requestListener = (req: any) => {
        browserRequests.push({
          url: req.url(),
          method: req.method(),
          postData: req.postData(),
        });
      };
      page.on('request', requestListener);

      // 1. Abre o catálogo público da Loja no mobile (390px)
      await comTimeout(
        page.goto(`http://${slug}.localhost:${PORT}/`, {
          waitUntil: 'networkidle0',
          timeout: 45000,
        }),
        50000,
        'goto catalogo'
      );

      // Confere banner inicial do Modo Em Você
      await comTimeout(
        page.waitForSelector('[data-testid="emvoce-banner-entrada"]', { timeout: 20000 }),
        25000,
        'waitForSelector banner entrada'
      );
      const textoBanner = await page.$eval(
        '[data-testid="emvoce-banner-entrada"]',
        (el) => el.textContent || ''
      );
      expect(textoBanner).toContain('Aplique sua foto em todos os modelos');
      expect(textoBanner).toContain('Tirar foto');
      expect(textoBanner).toContain('Enviar foto');

      // Confere responsividade 390px antes de ativar
      const scrollInicial = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollInicial).toBeLessThanOrEqual(390);

      // 2. Abre modal de captura ao clicar em "Enviar foto"
      await page.click('[data-testid="emvoce-btn-enviar"]');
      await comTimeout(
        page.waitForSelector('[data-testid="emvoce-modal-captura"]', { timeout: 15000 }),
        20000,
        'waitForSelector modal captura'
      );

      const textoModal = await page.$eval(
        '[data-testid="emvoce-modal-captura"]',
        (el) => el.textContent || ''
      );
      expect(textoModal).toContain('Rosto de frente');
      expect(textoModal).toContain('Boa luz');
      expect(textoModal).toContain('Sem óculos');
      expect(textoModal).toContain(
        'A foto é analisada no seu aparelho e não é enviada nem guardada pela loja.'
      );

      // 3. Envia a foto local e acompanha processamento até ativar o Modo Em Você
      const inputArquivo = await page.$('[data-testid="emvoce-input-foto"]');
      expect(inputArquivo).not.toBeNull();
      await (inputArquivo as any).uploadFile(FOTO_TESTE_PATH);

      // Aguarda banner ativo do Modo Em Você após o processamento local via @provotica/tryon
      await comTimeout(
        page.waitForSelector('[data-testid="emvoce-banner-ativo"]', { timeout: 60000 }),
        65000,
        'waitForSelector banner ativo'
      );

      const textoBannerAtivo = await page.$eval(
        '[data-testid="emvoce-banner-ativo"]',
        (el) => el.textContent || ''
      );
      expect(textoBannerAtivo).toContain('Você está vendo o catálogo no seu rosto');
      expect(textoBannerAtivo).toContain('2 de 3 armações aplicadas');
      expect(textoBannerAtivo).toContain('Trocar foto');
      expect(textoBannerAtivo).toContain('Remover minha foto');

      // 4. Confere cards com 3D vs card sem 3D no Modo Em Você
      const estadoCards = await page.evaluate(() => {
        const cards = Array.from(document.querySelectorAll('.cat-card'));
        return cards.map((card) => {
          const nome = card.querySelector('.cat-card-nome')?.textContent?.trim() || '';
          const imgSrc = card.querySelector('img.cat-card-img')?.getAttribute('src') || '';
          const texto = card.textContent || '';
          const temVerDetalhes = Array.from(card.querySelectorAll('a')).some((a) =>
            a.textContent?.includes('Ver detalhes')
          );
          const temProvar = Array.from(card.querySelectorAll('button')).some((b) =>
            b.textContent?.includes('Provar')
          );
          return { nome, imgSrc, texto, temVerDetalhes, temProvar };
        });
      });

      expect(estadoCards.length).toBe(3);

      const card3D1 = estadoCards.find((c) => c.nome.includes(nomeCom3D1));
      const card3D2 = estadoCards.find((c) => c.nome.includes(nomeCom3D2));
      const cardSem3D = estadoCards.find((c) => c.nome.includes(nomeSem3D));

      expect(card3D1).toBeDefined();
      expect(card3D1!.imgSrc.startsWith('blob:')).toBe(true);
      expect(card3D1!.temVerDetalhes).toBe(true);
      expect(card3D1!.temProvar).toBe(true);

      expect(card3D2).toBeDefined();
      expect(card3D2!.imgSrc.startsWith('blob:')).toBe(true);
      expect(card3D2!.temVerDetalhes).toBe(true);
      expect(card3D2!.temProvar).toBe(true);

      expect(cardSem3D).toBeDefined();
      expect(cardSem3D!.imgSrc.startsWith('blob:')).toBe(false);
      expect(cardSem3D!.texto).toContain('Só fotos, sem prova');
      expect(cardSem3D!.temVerDetalhes).toBe(true);
      expect(cardSem3D!.temProvar).toBe(false);

      // 5. Busca e filtros funcionam no Modo Em Você (mobile 390px e desktop 1280px)
      const scrollMobileAtivo = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollMobileAtivo).toBeLessThanOrEqual(390);

      await page.type('.cat-busca-campo', 'Tartaruga');
      await page.waitForFunction(
        (alvo) => {
          const cards = document.querySelectorAll('.cat-card');
          return cards.length === 1 && (cards[0].textContent || '').includes(alvo);
        },
        { timeout: 15000 },
        nomeCom3D2
      );

      // Confere que a miniatura aplicada permanece no card filtrado
      const srcFiltrado = await page.$eval(
        '.cat-card img.cat-card-img',
        (el) => el.getAttribute('src') || ''
      );
      expect(srcFiltrado.startsWith('blob:')).toBe(true);

      // Limpa busca
      await page.evaluate(() => {
        const input = document.querySelector('.cat-busca-campo') as HTMLInputElement;
        const setter = Object.getOwnPropertyDescriptor(
          window.HTMLInputElement.prototype,
          'value'
        )?.set;
        setter?.call(input, '');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await page.waitForFunction(
        () => document.querySelectorAll('.cat-card').length === 3,
        { timeout: 15000 }
      );

      // Redimensiona sem trocar a emulação do dispositivo, que recarregaria a página e apagaria a foto local.
      await page.setViewport({ width: 1280, height: 900, isMobile: true, hasTouch: true });
      await page.evaluate(() => {
        const selects = Array.from(document.querySelectorAll('.cat-select')) as HTMLSelectElement[];
        const selectTipo = selects.find((s) =>
          Array.from(s.options).some((o) => o.value === 'armacao_grau')
        );
        if (selectTipo) {
          selectTipo.value = 'armacao_grau';
          selectTipo.dispatchEvent(new Event('change', { bubbles: true }));
        }
      });
      await page.waitForFunction(
        (alvo) => {
          const cards = document.querySelectorAll('.cat-card');
          return cards.length === 1 && (cards[0].textContent || '').includes(alvo);
        },
        { timeout: 15000 },
        nomeCom3D2
      );

      // 6. Trocar foto reabre modal de captura e reprocessa localmente
      await page.click('[data-testid="emvoce-btn-trocar"]');
      await comTimeout(
        page.waitForSelector('[data-testid="emvoce-modal-captura"]', { timeout: 10000 }),
        15000,
        'waitForSelector modal troca'
      );
      const anterior = await page.$eval('.cat-card-img', img => img.getAttribute('src'));
      const inputTroca = await page.$('[data-testid="emvoce-input-foto"]');
      await (inputTroca as any).uploadFile(FOTO_TESTE_PATH);
      // O banner anterior continua montado durante a troca.
      await page.waitForFunction((antes) => {
        const atual = document.querySelector('.cat-card-img')?.getAttribute('src');
        return atual?.startsWith('blob:') && atual !== antes;
      }, { timeout: 60000 }, anterior);

      // 7. Remover minha foto volta ao estado inicial
      await page.click('[data-testid="emvoce-btn-remover"]');
      await comTimeout(
        page.waitForSelector('[data-testid="emvoce-banner-entrada"]', { timeout: 15000 }),
        20000,
        'waitForSelector banner entrada apos remocao'
      );

      const algumBlobRestante = await page.evaluate(() =>
        Array.from(document.querySelectorAll('.cat-card img.cat-card-img')).some((img) =>
          (img.getAttribute('src') || '').startsWith('blob:')
        )
      );
      expect(algumBlobRestante).toBe(false);

      page.off('request', requestListener);

      // ==========================================
      // AUDITORIA DE PRIVACIDADE DE REDE E STORAGE
      // ==========================================
      const reqsNaoGet = browserRequests.filter(
        (r) =>
          !['GET', 'OPTIONS', 'HEAD'].includes(r.method) &&
          !ehEventoAnonimo(r.url, r.method, r.postData)
      );
      expect(
        reqsNaoGet,
        `Nenhuma foto facial pode ser enviada por rede. Requisições não-GET: ${JSON.stringify(reqsNaoGet)}`
      ).toEqual([]);

      const reqsComPostData = browserRequests.filter(
        (r) => Boolean(r.postData) && !ehEventoAnonimo(r.url, r.method, r.postData)
      );
      expect(reqsComPostData, 'Nenhuma requisição pode conter postData fora de /api/eventos').toEqual([]);

      const logsInternos = await page.evaluate(() => (window as any).__redeLog);
      const fetchsNaoGet = (logsInternos.fetchCalls || []).filter(
        (f: any) =>
          !['GET', 'OPTIONS', 'HEAD'].includes(f.method) &&
          !(typeof f.url === 'string' && f.url.endsWith('/api/eventos'))
      );
      expect(fetchsNaoGet).toEqual([]);

      const xhrNaoGet = (logsInternos.xhrCalls || []).filter(
        (x: any) => !['GET', 'OPTIONS', 'HEAD'].includes(x.method)
      );
      expect(xhrNaoGet).toEqual([]);

      const beaconsProibidos = (logsInternos.beaconCalls || []).filter(
        (b: any) =>
          !(typeof b.url === 'string' && b.url.endsWith('/api/eventos') && (b.bodySize ?? 0) <= 1024)
      );
      expect(beaconsProibidos).toEqual([]);
      expect(logsInternos.wsCalls).toEqual([]);

      // Nenhuma foto/landmark gravada em localStorage, sessionStorage ou CacheStorage
      const storageViolations = await page.evaluate(async () => {
        const violations: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i) || '';
          const v = localStorage.getItem(k) || '';
          if (v.includes('data:image') || v.includes('blob:') || v.length > 50_000) {
            violations.push(`localStorage:${k}`);
          }
        }
        for (let i = 0; i < sessionStorage.length; i++) {
          const k = sessionStorage.key(i) || '';
          const v = sessionStorage.getItem(k) || '';
          if (v.includes('data:image') || v.includes('blob:') || v.length > 50_000) {
            violations.push(`sessionStorage:${k}`);
          }
        }
        if (typeof caches !== 'undefined') {
          const names = await caches.keys();
          for (const n of names) {
            const c = await caches.open(n);
            const keys = await c.keys();
            for (const req of keys) {
              if (req.url.includes('data:image')) {
                violations.push(`cache:${req.url}`);
              }
            }
          }
        }
        return violations;
      });
      expect(storageViolations).toEqual([]);
    } finally {
      await page.close().catch(() => {});
    }
  }, 120000);
});
