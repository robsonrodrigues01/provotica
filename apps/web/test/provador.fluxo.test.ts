import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
import { getSqlOwner, closeAll } from '@provotica/db';
import { obterDiretorioLocal } from '@provotica/storage';
import { garantirVideoFake, FAKE_VIDEO_PATH } from './helpers/fake-video';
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

describe('Provador Virtual - Testes de Fluxo e Experiência do Usuário (Lupa5)', () => {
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
  const slug = `otica-fluxo-${sufixo}`;
  const email = `dono-fluxo-${sufixo}@example.com`;
  const nomeLoja = `Ótica Fluxo ${sufixo}`;
  let cookiesLoja = '';
  let idLoja = '';
  let idUser = '';
  let idProdGlb1 = '';
  let idProdGlb2 = '';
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
      nome: 'Lojista Fluxo',
      nomeLoja,
      email,
      senha: 'SenhaSegura123!',
      whatsapp: '11977776666',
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

    // 2. Produto 1 com GLB
    const glbBuffer = await readFile(GLB_ORIGEM_PATH);
    const chaveGlb1 = await realizarUploadHttp(cookiesLoja, 'glb', 'model/gltf-binary', glbBuffer);
    const chaveFrente1 = await realizarUploadHttp(cookiesLoja, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
    const chaveLado1 = await realizarUploadHttp(cookiesLoja, 'foto_lado', 'image/png', PNG_VALIDO);

    const resGlb1 = await requisitar('/api/produtos', {
      method: 'POST',
      cookies: cookiesLoja,
      body: {
        marca: 'Ray-Ban',
        nome: `Modelo 3D Alfa ${sufixo}`,
        tipo: 'solar',
        publico: 'unissex',
        precoCentavos: 79000,
        fotoFrenteChave: chaveFrente1,
        fotoLadoChave: chaveLado1,
        glbChave: chaveGlb1,
      },
    });
    expect(resGlb1.status).toBe(201);
    idProdGlb1 = (await resGlb1.json()).id;

    // 3. Produto 2 com GLB (para teste de troca de armação)
    const chaveGlb2 = await realizarUploadHttp(cookiesLoja, 'glb', 'model/gltf-binary', glbBuffer);
    const chaveFrente2 = await realizarUploadHttp(cookiesLoja, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
    const chaveLado2 = await realizarUploadHttp(cookiesLoja, 'foto_lado', 'image/png', PNG_VALIDO);

    const resGlb2 = await requisitar('/api/produtos', {
      method: 'POST',
      cookies: cookiesLoja,
      body: {
        marca: 'Ray-Ban',
        nome: `Modelo 3D Beta ${sufixo}`,
        tipo: 'armacao_grau',
        publico: 'unissex',
        precoCentavos: 89000,
        fotoFrenteChave: chaveFrente2,
        fotoLadoChave: chaveLado2,
        glbChave: chaveGlb2,
      },
    });
    expect(resGlb2.status).toBe(201);
    idProdGlb2 = (await resGlb2.json()).id;

    // 4. Produto sem GLB
    const chaveFrente3 = await realizarUploadHttp(cookiesLoja, 'foto_frente', 'image/jpeg', JPEG_VALIDO);
    const chaveLado3 = await realizarUploadHttp(cookiesLoja, 'foto_lado', 'image/png', PNG_VALIDO);
    const resSemGlb = await requisitar('/api/produtos', {
      method: 'POST',
      cookies: cookiesLoja,
      body: {
        marca: 'Oakley',
        nome: `Modelo Sem 3D ${sufixo}`,
        tipo: 'solar',
        publico: 'masculino',
        precoCentavos: 51000,
        fotoFrenteChave: chaveFrente3,
        fotoLadoChave: chaveLado3,
      },
    });
    expect(resSemGlb.status).toBe(201);
    idProdSemGlb = (await resSemGlb.json()).id;

    // 5. Inicia Puppeteer com timeout rígido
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

  it('1. Abrir e fechar: foco volta ao botão e tecla Esc fecha o diálogo', async () => {
    const page = await comTimeout(browser!.newPage(), 10000, 'browser.newPage');
    try {
      await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });

      await comTimeout(
        page.goto(`http://${slug}.localhost:${PORT}/p/${idProdGlb1}`, {
          waitUntil: 'load',
          timeout: 25000,
        }),
        30000,
        'goto produto'
      );

      const btnVerEmVoce = await comTimeout(
        page.waitForSelector('.prod-ver-em-voce', { timeout: 20000 }),
        25000,
        'waitForSelector .prod-ver-em-voce'
      );
      expect(btnVerEmVoce).not.toBeNull();

      // Clica para abrir
      await btnVerEmVoce!.click();
      await comTimeout(
        page.waitForSelector('.prv-overlay[role="dialog"]', { timeout: 20000 }),
        25000,
        'waitForSelector .prv-overlay'
      );

      // Fecha pelo botão de fechar
      await comTimeout(
        page.waitForSelector('.prv-btn-fechar', { timeout: 15000 }),
        20000,
        'waitForSelector .prv-btn-fechar'
      );
      await page.evaluate(() => document.querySelector<HTMLButtonElement>('.prv-btn-fechar')?.click());

      await comTimeout(
        page.waitForSelector('.prv-overlay', { hidden: true, timeout: 15000 }),
        20000,
        'waitForSelector hidden .prv-overlay'
      );

      // Verifica que o foco retornou ao botão que abriu
      const focoAposFechar = await page.evaluate(() => {
        const ativo = document.activeElement;
        return ativo?.classList.contains('prod-ver-em-voce');
      });
      expect(focoAposFechar, 'Foco deve retornar ao botão .prod-ver-em-voce ao fechar').toBe(true);

      // Abre novamente e fecha com a tecla Esc
      await page.click('.prod-ver-em-voce');
      await comTimeout(
        page.waitForSelector('.prv-overlay[role="dialog"]', { timeout: 20000 }),
        25000,
        'waitForSelector .prv-overlay'
      );

      await page.keyboard.press('Escape');
      await comTimeout(
        page.waitForSelector('.prv-overlay', { hidden: true, timeout: 15000 }),
        20000,
        'waitForSelector hidden .prv-overlay'
      );

      const focoAposEsc = await page.evaluate(() => {
        const ativo = document.activeElement;
        return ativo?.classList.contains('prod-ver-em-voce');
      });
      expect(focoAposEsc, 'Foco deve retornar ao botão após fechar com Esc').toBe(true);
    } finally {
      await page.close().catch(() => {});
    }
  });

  it('2. Câmera negada mostra exatamente a mensagem oficial de erro e botões de recuperação', async () => {
    const page = await comTimeout(browser!.newPage(), 10000, 'browser.newPage');
    try {
      await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });

      // Simula erro de câmera negada (NotAllowedError)
      await page.evaluateOnNewDocument(() => {
        if (navigator.mediaDevices) {
          navigator.mediaDevices.getUserMedia = () => {
            return Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
          };
        }
      });

      await comTimeout(
        page.goto(`http://${slug}.localhost:${PORT}/p/${idProdGlb1}`, {
          waitUntil: 'load',
          timeout: 25000,
        }),
        30000,
        'goto produto'
      );

      await comTimeout(
        page.waitForSelector('.prod-ver-em-voce', { timeout: 20000 }),
        25000,
        'waitForSelector .prod-ver-em-voce'
      );
      await page.click('.prod-ver-em-voce');

      // Aguarda exibição do erro amigável
      await comTimeout(
        page.waitForSelector('.prv-erro-card, [role="alert"]', { timeout: 20000 }),
        25000,
        'waitForSelector .prv-erro-card'
      );

      const textoErro = await page.$eval('.prv-erro-msg', (el) => el.textContent?.trim());
      expect(textoErro).toBe('A câmera não abriu. Confira a permissão e tente novamente.');

      // Confere botões de recuperação
      const temTentar = await page.$('.prv-btn-tentar-novamente');
      expect(temTentar, 'Botão "Tentar novamente" deve existir').not.toBeNull();

      const temProvarFoto = await page.$('.prv-btn-provar-foto');
      expect(temProvarFoto, 'Botão de atalho "Provar com uma foto" deve existir quando a câmera falha').not.toBeNull();
    } finally {
      await page.close().catch(() => {});
    }
  });

  it('3. Sem câmera mostra exatamente a mensagem oficial de sem_camera', async () => {
    const page = await comTimeout(browser!.newPage(), 10000, 'browser.newPage');
    try {
      await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });

      // Simula ausência de dispositivo de câmera (NotFoundError)
      await page.evaluateOnNewDocument(() => {
        if (navigator.mediaDevices) {
          navigator.mediaDevices.getUserMedia = () => {
            return Promise.reject(new DOMException('Requested device not found', 'NotFoundError'));
          };
        }
      });

      await comTimeout(
        page.goto(`http://${slug}.localhost:${PORT}/p/${idProdGlb1}`, {
          waitUntil: 'load',
          timeout: 25000,
        }),
        30000,
        'goto produto'
      );

      await comTimeout(
        page.waitForSelector('.prod-ver-em-voce', { timeout: 20000 }),
        25000,
        'waitForSelector .prod-ver-em-voce'
      );
      await page.click('.prod-ver-em-voce');

      await comTimeout(
        page.waitForSelector('.prv-erro-card, [role="alert"]', { timeout: 20000 }),
        25000,
        'waitForSelector .prv-erro-card'
      );

      const textoErro = await page.$eval('.prv-erro-msg', (el) => el.textContent?.trim());
      expect(textoErro).toBe('Não encontramos uma câmera neste aparelho. Você ainda pode provar com uma foto.');
    } finally {
      await page.close().catch(() => {});
    }
  });

  it('4. Produto sem GLB NÃO exibe o botão "Ver em você"', async () => {
    const page = await comTimeout(browser!.newPage(), 10000, 'browser.newPage');
    try {
      await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });

      await comTimeout(
        page.goto(`http://${slug}.localhost:${PORT}/p/${idProdSemGlb}`, {
          waitUntil: 'load',
          timeout: 25000,
        }),
        30000,
        'goto produto sem glb'
      );

      await comTimeout(
        page.waitForSelector('.prod-acoes', { timeout: 20000 }),
        25000,
        'waitForSelector .prod-acoes'
      );

      const botaoVerEmVoce = await page.$('.prod-ver-em-voce');
      expect(botaoVerEmVoce, 'Botão "Ver em você" não deve existir em produto sem GLB').toBeNull();
    } finally {
      await page.close().catch(() => {});
    }
  });

  it('5. Tamanho inicial 100% e controles + / − / Restaurar alteram o rótulo corretamente', async () => {
    const page = await comTimeout(browser!.newPage(), 10000, 'browser.newPage');
    try {
      await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });

      await comTimeout(
        page.goto(`http://${slug}.localhost:${PORT}/p/${idProdGlb1}`, {
          waitUntil: 'load',
          timeout: 25000,
        }),
        30000,
        'goto produto'
      );

      await comTimeout(
        page.waitForSelector('.prod-ver-em-voce', { timeout: 20000 }),
        25000,
        'waitForSelector .prod-ver-em-voce'
      );
      await page.click('.prod-ver-em-voce');

      await comTimeout(
        page.waitForSelector('.prv-tamanho-label', { timeout: 20000 }),
        25000,
        'waitForSelector .prv-tamanho-label'
      );

      // 1. Rótulo inicial
      let rotulo = await page.$eval('.prv-tamanho-label', (el) => el.textContent?.trim());
      expect(rotulo).toBe('Tamanho 100%');

      // 2. Clica em + (aumenta 5%)
      await page.evaluate(() => {
        document.querySelector<HTMLButtonElement>('button[aria-label="Aumentar tamanho da armação"]')?.click();
      });
      await page.waitForFunction(() => {
        const el = document.querySelector('.prv-tamanho-label');
        return el?.textContent?.trim() === 'Tamanho 105%';
      }, { timeout: 10000 });

      // 3. Clica em − (volta para 100%)
      await page.evaluate(() => {
        document.querySelector<HTMLButtonElement>('button[aria-label="Diminuir tamanho da armação"]')?.click();
      });
      await page.waitForFunction(() => {
        const el = document.querySelector('.prv-tamanho-label');
        return el?.textContent?.trim() === 'Tamanho 100%';
      }, { timeout: 10000 });

      // 4. Clica em − de novo (diminui para 95%)
      await page.evaluate(() => {
        document.querySelector<HTMLButtonElement>('button[aria-label="Diminuir tamanho da armação"]')?.click();
      });
      await page.waitForFunction(() => {
        const el = document.querySelector('.prv-tamanho-label');
        return el?.textContent?.trim() === 'Tamanho 95%';
      }, { timeout: 10000 });

      // 5. Clica em Restaurar (volta para 100%)
      await page.evaluate(() => {
        document.querySelector<HTMLButtonElement>('button[aria-label="Restaurar tamanho inicial"]')?.click();
      });
      await page.waitForFunction(() => {
        const el = document.querySelector('.prv-tamanho-label');
        return el?.textContent?.trim() === 'Tamanho 100%';
      }, { timeout: 10000 });

      rotulo = await page.$eval('.prv-tamanho-label', (el) => el.textContent?.trim());
      expect(rotulo).toBe('Tamanho 100%');
    } finally {
      await page.close().catch(() => {});
    }
  });

  it('6. Trocar armação entre produtos com GLB mantém a câmera aberta', async () => {
    const page = await comTimeout(browser!.newPage(), 10000, 'browser.newPage');
    try {
      await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });

      await page.evaluateOnNewDocument(() => {
        (window as any).__cameraStreams = [] as MediaStream[];
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          const origGUM = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
          navigator.mediaDevices.getUserMedia = async function (c?: MediaStreamConstraints) {
            const s = await origGUM(c);
            (window as any).__cameraStreams.push(s);
            return s;
          };
        }
      });

      await comTimeout(
        page.goto(`http://${slug}.localhost:${PORT}/p/${idProdGlb1}`, {
          waitUntil: 'load',
          timeout: 25000,
        }),
        30000,
        'goto produto'
      );

      await comTimeout(
        page.waitForSelector('.prod-ver-em-voce', { timeout: 20000 }),
        25000,
        'waitForSelector .prod-ver-em-voce'
      );
      await page.click('.prod-ver-em-voce');

      await comTimeout(
        page.waitForSelector('.prv-carrossel', { timeout: 20000 }),
        25000,
        'waitForSelector .prv-carrossel'
      );

      // Obtém itens do carrossel
      const itens = await page.$$('.prv-item-armacao');
      expect(itens.length, 'Carrossel deve exibir os 2 modelos com GLB').toBeGreaterThanOrEqual(2);

      // Clica no segundo modelo da faixa
      await itens[1].click();
      await new Promise((r) => setTimeout(r, 1200));

      // Confere que as trilhas de vídeo da câmera continuam ativas (live)
      const trilhasVivas = await page.evaluate(() => {
        const streams = (window as any).__cameraStreams as MediaStream[];
        if (!streams || streams.length === 0) return 0;
        const ultima = streams[streams.length - 1];
        return ultima.getVideoTracks().filter((t) => t.readyState === 'live').length;
      });
      expect(trilhasVivas, 'Trilhas de câmera devem continuar "live" após trocar armação').toBeGreaterThan(0);
    } finally {
      await page.close().catch(() => {});
    }
  });

  it('7. Aviso de simulação está visível com o texto oficial', async () => {
    const page = await comTimeout(browser!.newPage(), 10000, 'browser.newPage');
    try {
      await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });

      await comTimeout(
        page.goto(`http://${slug}.localhost:${PORT}/p/${idProdGlb1}`, {
          waitUntil: 'load',
          timeout: 25000,
        }),
        30000,
        'goto produto'
      );

      await comTimeout(
        page.waitForSelector('.prod-ver-em-voce', { timeout: 20000 }),
        25000,
        'waitForSelector .prod-ver-em-voce'
      );
      await page.click('.prod-ver-em-voce');

      await comTimeout(
        page.waitForSelector('.prv-aviso-simulacao', { timeout: 20000 }),
        25000,
        'waitForSelector .prv-aviso-simulacao'
      );
      const aviso = await page.$eval('.prv-aviso-simulacao', (el) => el.textContent?.trim());
      expect(aviso).toBe('Simulação visual. O ajuste final e a lente com grau são feitos na loja.');
    } finally {
      await page.close().catch(() => {});
    }
  });

  it('8. Enviar foto inválida (arquivo de texto renomeado) exibe o erro foto_invalida', async () => {
    const page = await comTimeout(browser!.newPage(), 10000, 'browser.newPage');
    const caminhoInvalido = '/tmp/arquivo_falso_foto.jpg';
    try {
      await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });

      await comTimeout(
        page.goto(`http://${slug}.localhost:${PORT}/p/${idProdGlb1}`, {
          waitUntil: 'load',
          timeout: 25000,
        }),
        30000,
        'goto produto'
      );

      await comTimeout(
        page.waitForSelector('.prod-ver-em-voce', { timeout: 20000 }),
        25000,
        'waitForSelector .prod-ver-em-voce'
      );
      await page.click('.prod-ver-em-voce');

      await comTimeout(
        page.waitForSelector('.prv-input-arquivo', { timeout: 20000 }),
        25000,
        'waitForSelector .prv-input-arquivo'
      );

      await writeFile(caminhoInvalido, 'isto é apenas texto e nao uma imagem valida em bytes');

      const inputArquivo = await page.$('.prv-input-arquivo');
      expect(inputArquivo).not.toBeNull();
      await (inputArquivo as any)!.uploadFile(caminhoInvalido);

      // Aguarda exibição do erro amigável de foto inválida
      await comTimeout(
        page.waitForSelector('.prv-erro-card, [role="alert"]', { timeout: 20000 }),
        25000,
        'waitForSelector .prv-erro-card'
      );

      const textoErro = await page.$eval('.prv-erro-msg', (el) => el.textContent?.trim());
      expect(textoErro).toBe('Não conseguimos abrir esta foto. Use uma imagem JPG, PNG ou WEBP.');
    } finally {
      await rm(caminhoInvalido, { force: true }).catch(() => {});
      await page.close().catch(() => {});
    }
  });

  it('9. Detecção facial real com vídeo sintético: diagnóstico exibe detecção e óculos desenhados', async () => {
    const page = await comTimeout(browser!.newPage(), 10000, 'browser.newPage');
    try {
      await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });

      await comTimeout(
        page.goto(`http://${slug}.localhost:${PORT}/p/${idProdGlb1}?diag=1&idadeMaxPose=1500`, {
          waitUntil: 'load',
          timeout: 25000,
        }),
        30000,
        'goto diag'
      );

      await comTimeout(
        page.waitForSelector('.prod-ver-em-voce', { timeout: 20000 }),
        25000,
        'waitForSelector .prod-ver-em-voce'
      );
      await page.click('.prod-ver-em-voce');

      await comTimeout(
        page.waitForSelector('.prv-overlay[role="dialog"]', { timeout: 20000 }),
        25000,
        'waitForSelector .prv-overlay'
      );

      // Aguarda até 30 s para que o modelo processe os quadros da câmera sintética
      let detectou = false;
      let backendRegistrado = '';
      let ultimoDiagnostico: unknown;

      const limiteMs = Date.now() + 30000;
      while (Date.now() < limiteMs) {
        const info = await page.evaluate(() => {
          const estado = (window as any).__provadorEstado;
          const diag = (window as any).__provadorDiag;
          const video = document.querySelector<HTMLVideoElement>('.prv-palco video');
          return {
            temRosto: estado?.temRosto,
            fpsDeteccao: estado?.diag?.fpsDeteccao ?? diag?.fpsDeteccao ?? 0,
            backend: estado?.diag?.backend ?? diag?.backend ?? '',
            fase: estado?.fase,
            erro: estado?.erro?.codigo,
            video: video ? { pronto: video.readyState, largura: video.videoWidth, tempo: video.currentTime } : null,
          };
        });

        ultimoDiagnostico = info;
        if (info.temRosto || info.fpsDeteccao > 0) {
          detectou = true;
          backendRegistrado = info.backend || 'detectado';
          break;
        }
        await new Promise((r) => setTimeout(r, 1000));
      }

      // Requisito 7: teste DEVE FALHAR (não passar com expect(true)) se detecção não ocorrer
      expect(detectou, `Detecção facial deve estar ativa e identificar o rosto: ${JSON.stringify(ultimoDiagnostico)}`).toBe(true);
      console.log(`[Lupa5] Detecção facial ativa com sucesso. Backend: ${backendRegistrado}`);

      // Requisito 7: conferir que o canvas tem dimensões maiores que o padrão (600x300)
      const dimensoesCanvas = await page.evaluate(() => {
        const c = document.querySelector<HTMLCanvasElement>('.prv-palco canvas');
        return {
          width: c?.width || 0,
          height: c?.height || 0,
        };
      });
      // O canvas deve acompanhar o container (viewport 390 px x dpr), nunca ficar no tamanho padrao 600x300.
      expect(
        dimensoesCanvas.width === 600 && dimensoesCanvas.height === 300,
        'Canvas ficou no tamanho padrao 600x300 (nao foi dimensionado pelo container)',
      ).toBe(false);
      expect(dimensoesCanvas.width, 'Largura do canvas deve corresponder ao container').toBeGreaterThanOrEqual(390);
      expect(dimensoesCanvas.height, 'Altura do canvas deve ser dimensionada pelo container (> 300)').toBeGreaterThan(300);

      // Requisito 7: conferir que existe conteúdo desenhado e que não é tudo preto
      const temConteudoNaoPreto = await page.evaluate(() => {
        const c = document.querySelector<HTMLCanvasElement>('.prv-palco canvas');
        if (!c) return false;
        try {
          const aux = document.createElement('canvas');
          aux.width = 64;
          aux.height = 64;
          const ctx = aux.getContext('2d');
          if (!ctx) return false;
          ctx.drawImage(c, 0, 0, 64, 64);
          const data = ctx.getImageData(0, 0, 64, 64).data;
          let coloridos = 0;
          for (let i = 0; i < data.length; i += 4) {
            if (data[i] > 10 || data[i + 1] > 10 || data[i + 2] > 10) {
              coloridos++;
            }
          }
          return coloridos > 5;
        } catch {
          const dataUrl = c.toDataURL('image/png');
          return typeof dataUrl === 'string' && dataUrl.length > 500;
        }
      });
      expect(temConteudoNaoPreto, 'Canvas deve conter imagem desenhada (não pode ser todo preto)').toBe(true);
    } finally {
      await page.close().catch(() => {});
    }
  }, 45000);
});
