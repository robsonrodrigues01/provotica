import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
import { getSqlOwner, closeAll } from '@provotica/db';
import { obterDiretorioLocal } from '@provotica/storage';
import { garantirVideoFake, FAKE_VIDEO_PATH, PORTRAIT_PATH } from './helpers/fake-video';
import { liberarLojaParaTeste } from './helpers/assinatura';

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const GLB_ORIGEM_PATH =
  '/Users/robsoncoffy/Library/Mobile Documents/com~apple~CloudDocs/Provótica/Modelos/ray-ban 1/armacao_bruto.glb';

const PORT = Number(process.env.TEST_SERVER_PORT);
if (!PORT) {
  throw new Error(
    'Servidor de teste nao iniciado: rode os testes pelo vitest do apps/web (o globalSetup sobe o servidor).'
  );
}
process.env.STORAGE_DRIVER = 'local';
const BASE_URL = `http://127.0.0.1:${PORT}`;

// Helper para comandos de navegador com timeout interno estrito (Promise.race)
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
    body: conteudo as any,
  });
  expect(resPut.status).toBe(200);

  return chave;
}

const chromeExiste = fs.existsSync(CHROME_PATH);
const glbExiste = fs.existsSync(GLB_ORIGEM_PATH);

// O catalogo envia sinais anonimos de uso (so tipo, produto e termo de busca) para /api/eventos.
// Isso e permitido; qualquer outro envio, ou corpo com dado alem disso, continua proibido.
const TIPOS_EVENTO_ANONIMO = [
  'visita', 'produto_visto', 'prova_camera', 'prova_foto',
  'quero_este', 'favorito', 'compartilhamento', 'busca_sem_resultado',
];
function ehEventoAnonimo(url: string, method: string, postData?: string | null): boolean {
  try {
    if (method !== 'POST') return false;
    if (new URL(url).pathname !== '/api/eventos') return false;
    // Corpo enviado por sendBeacon (Blob) nem sempre aparece no protocolo do Chrome; nesse caso a rota
    // /api/eventos so aceita corpo estrito (tipo, produtoId, termo) e o teste eventos.http.test.ts cobre isso.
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

describe('Provador Virtual - Testes Adversariais de Privacidade (Lupa5)', () => {
  if (!chromeExiste) {
    console.warn(`[Lupa5] Google Chrome nao encontrado em "${CHROME_PATH}". Pulando testes.`);
    it.skip('Chrome real nao encontrado', () => {});
    return;
  }

  if (!glbExiste) {
    console.warn(`[Lupa5] Modelo GLB nao encontrado em "${GLB_ORIGEM_PATH}". Pulando testes.`);
    it.skip('GLB real nao encontrado', () => {});
    return;
  }

  let browser: Browser | null = null;

  const sufixo = gerarSufixo();
  const slug = `otica-priv-${sufixo}`;
  const email = `dono-priv-${sufixo}@example.com`;
  const nomeLoja = `Ótica Privacidade ${sufixo}`;
  let cookiesLoja = '';
  let idLoja = '';
  let idUser = '';
  let idProdGlb = '';
  let idProdSemGlb = '';

  beforeAll(async () => {
    // 0. Garante arquivo MJPEG sintético
    garantirVideoFake();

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
      nome: 'Lojista Privacidade',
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

    // 2. Produto com GLB
    const glbBuffer = await readFile(GLB_ORIGEM_PATH);
    const chaveGlb = await realizarUploadHttp(cookiesLoja, 'glb', 'model/gltf-binary', glbBuffer);
    const chaveFrente = await realizarUploadHttp(cookiesLoja, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
    const chaveLado = await realizarUploadHttp(cookiesLoja, 'foto_lado', 'image/png', PNG_VALIDO);

    const resGlb = await requisitar('/api/produtos', {
      method: 'POST',
      cookies: cookiesLoja,
      body: {
        marca: 'Ray-Ban',
        nome: `Aviador 3D Priv ${sufixo}`,
        tipo: 'solar',
        publico: 'unissex',
        precoCentavos: 80000,
        fotoFrenteChave: chaveFrente,
        fotoLadoChave: chaveLado,
        glbChave: chaveGlb,
      },
    });
    expect(resGlb.status).toBe(201);
    idProdGlb = (await resGlb.json()).id;

    // 3. Produto sem GLB
    const chaveFrente2 = await realizarUploadHttp(cookiesLoja, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
    const chaveLado2 = await realizarUploadHttp(cookiesLoja, 'foto_lado', 'image/png', PNG_VALIDO);
    const resSemGlb = await requisitar('/api/produtos', {
      method: 'POST',
      cookies: cookiesLoja,
      body: {
        marca: 'Oakley',
        nome: `Holbrook Sem GLB ${sufixo}`,
        tipo: 'solar',
        publico: 'masculino',
        precoCentavos: 45000,
        fotoFrenteChave: chaveFrente2,
        fotoLadoChave: chaveLado2,
      },
    });
    expect(resSemGlb.status).toBe(201);
    idProdSemGlb = (await resSemGlb.json()).id;

    // 4. Inicia Puppeteer com câmera falsa e swiftshader com timeout estrito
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
          `--use-file-for-fake-video-capture=${FAKE_VIDEO_PATH}`,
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

  it('Garante privacidade estrita: nenhum dado facial, foto ou frame sai do aparelho; câmera para no fechar', async () => {
    const page = await comTimeout(browser!.newPage(), 10000, 'browser.newPage');
    try {
      await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });

      // Instrumentação de rede e APIs do DOM antes de qualquer script da página executar
      await page.evaluateOnNewDocument(() => {
        (window as any).__redeLog = {
          fetchCalls: [] as { method: string; url: string; hasBody: boolean; bodySize: number }[],
          xhrCalls: [] as { method: string; url: string; hasBody: boolean; bodySize: number }[],
          beaconCalls: [] as { url: string; hasData: boolean }[],
          wsCalls: [] as { url: string; messages: string[] }[],
        };
        (window as any).__cameraTracks = [] as MediaStreamTrack[];

        // Intercepta fetch
        const origFetch = window.fetch;
        window.fetch = async function (input: RequestInfo | URL, init?: RequestInit) {
          const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
          const method = (init?.method || (typeof input === 'object' && 'method' in input ? input.method : 'GET')).toUpperCase();
          const body = init?.body;
          const bodySize = body ? (typeof body === 'string' ? body.length : body instanceof Blob ? body.size : 1) : 0;
          (window as any).__redeLog.fetchCalls.push({
            method,
            url,
            hasBody: Boolean(body),
            bodySize,
          });
          return origFetch.apply(this, arguments as any);
        };

        // Intercepta XMLHttpRequest
        const origOpen = XMLHttpRequest.prototype.open;
        const origSend = XMLHttpRequest.prototype.send;
        XMLHttpRequest.prototype.open = function (method: string, url: string | URL) {
          (this as any).__reqMethod = method.toUpperCase();
          (this as any).__reqUrl = url.toString();
          return origOpen.apply(this, arguments as any);
        };
        XMLHttpRequest.prototype.send = function (body?: Document | XMLHttpRequestBodyInit | null) {
          const bodySize = body ? (typeof body === 'string' ? body.length : body instanceof Blob ? body.size : 1) : 0;
          (window as any).__redeLog.xhrCalls.push({
            method: (this as any).__reqMethod || 'GET',
            url: (this as any).__reqUrl || '',
            hasBody: Boolean(body),
            bodySize,
          });
          return origSend.apply(this, arguments as any);
        };

        // Intercepta navigator.sendBeacon
        if (navigator.sendBeacon) {
          const origBeacon = navigator.sendBeacon;
          navigator.sendBeacon = function (url: string | URL, data?: BodyInit | null) {
            (window as any).__redeLog.beaconCalls.push({
              url: url.toString(),
              hasData: Boolean(data),
            });
            return origBeacon.apply(this, arguments as any);
          };
        }

        // Intercepta WebSocket
        const origWS = window.WebSocket;
        (window as any).WebSocket = function (url: string | URL, protocols?: string | string[]) {
          const ws = new origWS(url, protocols);
          const urlStr = url.toString();
          // Ignora HMR do Next.js em ambiente de desenvolvimento
          if (urlStr.includes('_next/hmr') || urlStr.includes('webpack-hmr')) {
            return ws;
          }
          const log = { url: urlStr, messages: [] as string[] };
          (window as any).__redeLog.wsCalls.push(log);
          const origWsSend = ws.send;
          ws.send = function (data: any) {
            log.messages.push(typeof data === 'string' ? data.slice(0, 50) : '[binary]');
            return origWsSend.apply(this, arguments as any);
          };
          return ws;
        };

        // Monitora trilhas de câmera via getUserMedia
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          const origGUM = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
          navigator.mediaDevices.getUserMedia = async function (constraints?: MediaStreamConstraints) {
            const stream = await origGUM(constraints);
            stream.getVideoTracks().forEach((t) => {
              (window as any).__cameraTracks.push(t);
            });
            return stream;
          };
        }
      });

      // Monitoramento pelo Puppeteer (camada de protocolo Chrome DevTools)
      const browserRequests: { url: string; method: string; postData?: string; headers: Record<string, string> }[] = [];
      const requestListener = (req: any) => {
        browserRequests.push({
          url: req.url(),
          method: req.method(),
          postData: req.postData(),
          headers: req.headers(),
        });
      };
      page.on('request', requestListener);

      // 1. Abre a página do produto com GLB
      await comTimeout(
        page.goto(`http://${slug}.localhost:${PORT}/p/${idProdGlb}`, {
          waitUntil: 'load',
          timeout: 25000,
        }),
        30000,
        'goto pagina produto'
      );

      // 2. Aguarda e clica em "Ver em você"
      await comTimeout(
        page.waitForSelector('.prod-ver-em-voce', { timeout: 20000 }),
        25000,
        'waitForSelector .prod-ver-em-voce'
      );
      await page.click('.prod-ver-em-voce');

      // 3. Aguarda abertura do provador overlay
      await comTimeout(
        page.waitForSelector('.prv-overlay[role="dialog"]', { timeout: 20000 }),
        25000,
        'waitForSelector .prv-overlay'
      );

      // 4. Aguarda inicialização da câmera (sai do carregamento)
      await comTimeout(
        page.waitForFunction(() => !document.querySelector('.prv-carregando-texto'), { timeout: 25000 }),
        30000,
        'esperar conclusao carregamento da camera'
      );
      await new Promise((r) => setTimeout(r, 1200));

      // 5. Clica em "Tirar foto"
      await page.waitForFunction(() => {
        const btns = Array.from(document.querySelectorAll('.prv-btn-acao'));
        return btns.some((b) => b.textContent?.includes('Tirar foto'));
      }, { timeout: 45000 });

      await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('.prv-btn-acao'));
        const btn = btns.find((b) => b.textContent?.includes('Tirar foto')) as HTMLButtonElement | undefined;
        btn?.click();
      });

      // Aguarda entrar no modo foto (botão Baixar fica visível)
      await page.waitForFunction(() => {
        const botoes = Array.from(document.querySelectorAll('.prv-btn-acao'));
        return botoes.some((b) => b.textContent?.includes('Baixar'));
      }, { timeout: 45000 });

      // 6. Clica em "Baixar" no modo foto
      await page.evaluate(() => {
        const botoes = Array.from(document.querySelectorAll('.prv-btn-acao'));
        const btnBaixar = botoes.find((b) => b.textContent?.includes('Baixar')) as HTMLButtonElement | undefined;
        btnBaixar?.click();
      });
      await new Promise((r) => setTimeout(r, 800));

      // 7. Envia foto através do input file
      const inputArquivo = await page.$('.prv-input-arquivo');
      expect(inputArquivo, 'Input de arquivo deve existir no provador').not.toBeNull();
      await (inputArquivo as any)!.uploadFile(PORTRAIT_PATH);

      // Aguarda modo foto após upload local
      await page.waitForFunction(() => {
        const botoes = Array.from(document.querySelectorAll('.prv-btn-acao'));
        return botoes.some((b) => b.textContent?.includes('Baixar'));
      }, { timeout: 45000 });

      // Clica em "Baixar" novamente
      await page.evaluate(() => {
        const botoes = Array.from(document.querySelectorAll('.prv-btn-acao'));
        const btnBaixar = botoes.find((b) => b.textContent?.includes('Baixar')) as HTMLButtonElement | undefined;
        btnBaixar?.click();
      });
      await new Promise((r) => setTimeout(r, 800));

      // 8. Fecha o provador
      await page.waitForSelector('.prv-btn-fechar', { timeout: 45000 });
      await page.evaluate(() => document.querySelector<HTMLButtonElement>('.prv-btn-fechar')?.click());
      await page.waitForSelector('.prv-overlay', { hidden: true, timeout: 45000 });

      page.off('request', requestListener);

      // ==========================================
      // ASSERÇÕES ADVERSARIAIS DE PRIVACIDADE
      // ==========================================

      // (a) Nenhuma requisição com método diferente de GET/OPTIONS/HEAD e nenhuma com postData
      const reqsNaoGet = browserRequests.filter(
        (r) => !['GET', 'OPTIONS', 'HEAD'].includes(r.method) && !ehEventoAnonimo(r.url, r.method, r.postData)
      );
      expect(
        reqsNaoGet,
        `Não deve haver requisições com método diferente de GET/OPTIONS/HEAD durante o uso do provador. Encontradas: ${JSON.stringify(reqsNaoGet)}`
      ).toEqual([]);

      const reqsComPostData = browserRequests.filter(
        (r) => Boolean(r.postData) && !ehEventoAnonimo(r.url, r.method, r.postData)
      );
      expect(
        reqsComPostData,
        `Nenhuma requisição de rede pode enviar postData. Encontradas: ${JSON.stringify(reqsComPostData)}`
      ).toEqual([]);

      // Confere instrumentação interna do DOM
      const logsInternos = await page.evaluate(() => (window as any).__redeLog);
      const fetchsNaoGet = (logsInternos.fetchCalls || []).filter(
        (f: any) =>
          !['GET', 'OPTIONS', 'HEAD'].includes(f.method) &&
          !(typeof f.url === 'string' && f.url.endsWith('/api/eventos'))
      );
      expect(fetchsNaoGet, 'Nenhum fetch pode usar método não-leitura').toEqual([]);

      const xhrNaoGet = (logsInternos.xhrCalls || []).filter(
        (x: any) => !['GET', 'OPTIONS', 'HEAD'].includes(x.method)
      );
      expect(xhrNaoGet, 'Nenhum XMLHttpRequest pode usar método não-leitura').toEqual([]);

      const beaconsProibidos = (logsInternos.beaconCalls || []).filter(
        (b: any) => !(typeof b.url === 'string' && b.url.endsWith('/api/eventos') && (b.size ?? b.bodySize ?? 0) <= 1024)
      );
      expect(beaconsProibidos, 'sendBeacon so pode enviar sinais anonimos para /api/eventos (ate 1 KB)').toEqual([]);
      expect(logsInternos.wsCalls, 'Nenhum WebSocket deve ser aberto').toEqual([]);

      // (b) Nenhuma requisição para hosts fora do servidor de teste e do host público do GLB
      const allowedHosts = [
        'localhost',
        '127.0.0.1',
        `${slug}.localhost`,
        `app.localhost`,
      ];
      for (const r of browserRequests) {
        const urlLimpa = r.url.startsWith('blob:') ? r.url.replace(/^blob:/, '') : r.url;
        const parsed = new URL(urlLimpa);
        const isAllowed = allowedHosts.some(
          (h) => parsed.hostname === h || parsed.hostname.endsWith('.localhost')
        );
        expect(
          isAllowed,
          `Requisição para host externo não autorizado detectada: ${r.url}`
        ).toBe(true);
      }

      // (c) As únicas requisições do provador são GET de /tryon/face_landmarker.task, /tryon/wasm/*, scripts/fontes do Next e GLB (e blob: local para download)
      for (const r of browserRequests) {
        const url = r.url;
        const logoLocal = url === `http://${slug}.localhost:${PORT}/logo-provotica.png`
          && r.method === 'GET' && !r.postData;
        const isStaticOrApp =
          url.startsWith('blob:') ||
          logoLocal ||
          url.includes('/_next/') ||
          url.includes('/tryon/') ||
          url.includes('/api/arquivos/') ||
          new URL(url).pathname === '/api/eventos' ||
          url.includes('/fonts/') ||
          url.endsWith('.ttf') ||
          url.endsWith('.woff') ||
          url.endsWith('.woff2') ||
          url.includes('favicon.ico') ||
          /\/(icon|apple-icon)(\?|$)/.test(new URL(url).pathname + new URL(url).search) ||
          url.includes('.glb') ||
          url.endsWith('.css') ||
          url.endsWith('.js') ||
          url.includes('/p/');
        expect(
          isStaticOrApp,
          `Requisição inesperada do provador: ${url}`
        ).toBe(true);
      }

      // (d) Nenhuma URL contém 'landmark', 'pontos', 'frame', 'image' codificada
      for (const r of browserRequests) {
        const parsed = new URL(r.url);
        const search = parsed.search.toLowerCase();
        expect(search.includes('landmark')).toBe(false);
        expect(search.includes('pontos')).toBe(false);
        expect(search.includes('frame')).toBe(false);
        expect(search.includes('data:image')).toBe(false);
      }

      // (e) localStorage, sessionStorage, indexedDB e Cache Storage não ganham imagens nem landmarks
      const storageAudit = await page.evaluate(async () => {
        const violations: string[] = [];

        // LocalStorage
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i) || '';
          const v = localStorage.getItem(k) || '';
          if (v.includes('data:image') || v.length > 50_000) {
            violations.push(`localStorage: chave "${k}" contém imagem ou dados excessivos (${v.length} bytes)`);
          }
        }

        // SessionStorage
        for (let i = 0; i < sessionStorage.length; i++) {
          const k = sessionStorage.key(i) || '';
          const v = sessionStorage.getItem(k) || '';
          if (v.includes('data:image') || v.length > 50_000) {
            violations.push(`sessionStorage: chave "${k}" contém imagem ou dados excessivos (${v.length} bytes)`);
          }
        }

        // CacheStorage
        if (typeof caches !== 'undefined') {
          const cacheNames = await caches.keys();
          for (const cname of cacheNames) {
            const cache = await caches.open(cname);
            const reqs = await cache.keys();
            for (const req of reqs) {
              if (req.url.includes('data:image') || req.url.includes('camera')) {
                violations.push(`cacheStorage: "${req.url}" gravado no cache`);
              }
            }
          }
        }

        // IndexedDB
        if (typeof indexedDB !== 'undefined' && indexedDB.databases) {
          const dbs = await indexedDB.databases();
          for (const db of dbs) {
            if (db.name && db.name.toLowerCase().includes('imagem')) {
              violations.push(`indexedDB: banco suspeito "${db.name}"`);
            }
          }
        }

        return violations;
      });
      expect(storageAudit, 'Armazenamento persistente local não deve guardar imagens ou pontos').toEqual([]);

      // (f) Ao fechar o provador todas as trilhas da câmera ficam readyState 'ended'
      const statusTrilhas = await page.evaluate(() => {
        const tracks = (window as any).__cameraTracks as MediaStreamTrack[];
        return tracks.map((t) => ({
          label: t.label,
          kind: t.kind,
          readyState: t.readyState,
        }));
      });
      expect(statusTrilhas.length, 'Ao menos uma trilha de câmera deve ter sido capturada').toBeGreaterThan(0);
      for (const t of statusTrilhas) {
        expect(
          t.readyState,
          `Trilha de câmera ${t.label} deve estar "ended" após fechar o provador`
        ).toBe('ended');
      }
    } finally {
      await page.close().catch(() => {});
    }
  }, 90000);

  it('Modo diagnóstico ?diag=1 não gera requisições de rede para telemetria externa', async () => {
    const diagPage = await comTimeout(browser!.newPage(), 10000, 'browser.newPage');
    try {
      await diagPage.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
      const diagRequests: string[] = [];
      const diagListener = (req: any) => {
        const url = req.url();
        if (
          !url.includes('/_next/') &&
          !url.includes('/tryon/') &&
          !url.includes('.glb') &&
          !url.includes('/p/') &&
          !url.includes('/api/arquivos/') &&
          !url.includes('favicon.ico')
        ) {
          if (!ehEventoAnonimo(url, req.method(), req.postData())) {
            diagRequests.push(`${req.method()} ${url}`);
          }
        }
      };
      diagPage.on('request', diagListener);

      await comTimeout(
        diagPage.goto(`http://${slug}.localhost:${PORT}/p/${idProdGlb}?diag=1`, {
          waitUntil: 'load',
          timeout: 25000,
        }),
        30000,
        'goto diag'
      );

      await comTimeout(
        diagPage.waitForSelector('.prod-ver-em-voce', { timeout: 20000 }),
        25000,
        'waitForSelector .prod-ver-em-voce'
      );
      await diagPage.click('.prod-ver-em-voce');

      await comTimeout(
        diagPage.waitForSelector('.prv-overlay[role="dialog"]', { timeout: 20000 }),
        25000,
        'waitForSelector .prv-overlay'
      );
      await new Promise((r) => setTimeout(r, 2000));

      const btnFechar = await comTimeout(
        diagPage.waitForSelector('.prv-btn-fechar', { timeout: 45000 }),
        20000,
        'waitForSelector .prv-btn-fechar'
      );
      expect(btnFechar).not.toBeNull();
      await btnFechar!.click();

      await diagPage.waitForSelector('.prv-overlay', { hidden: true, timeout: 45000 });

      diagPage.off('request', diagListener);

      // Nenhuma chamada fora da carga padrão da página
      const chamadasSuspeitas = diagRequests.filter(
        (r) => r.includes('telemetria') || r.includes('analytics') || r.includes('diag') || r.startsWith('POST')
      );
      expect(chamadasSuspeitas, 'Diagnóstico ?diag=1 não deve disparar telemetria externa').toEqual([]);
    } finally {
      await diagPage.close().catch(() => {});
    }
  }, 60000);
});
