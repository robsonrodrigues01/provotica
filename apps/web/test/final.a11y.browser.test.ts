import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
import { getSqlOwner, closeAll } from '@provotica/db';
import { LAYOUTS, type LayoutLoja } from '@provotica/shared';
import { liberarLojaParaTeste } from './helpers/assinatura';

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = Number(process.env.TEST_SERVER_PORT || process.env.TEST_PORT || 3260);
const BASE_URL = `http://127.0.0.1:${PORT}`;

const createdLojaIds: string[] = [];
const createdSlugs: string[] = [];
const createdUserIds: string[] = [];
const createdEmails: string[] = [];
const createdProductIds: string[] = [];
const chavesParaLimpar: string[] = [];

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

interface InspecaoA11y {
  scrollWidth: number;
  estouroLargura: string[];
  elementosSemNomeAcessivel: string[];
  imagensSemAlt: string[];
  temLangPtBr: boolean;
  totalH1: number;
  violacoesContraste: Array<{
    seletor: string;
    texto: string;
    cor: string;
    fundo: string;
    razao: number;
    minimo: number;
  }>;
  alvosToque?: {
    total: number;
    menores: number;
    percentualMenores: number;
    exemplosMenores: string[];
  };
}

describe('Fase 6: final.a11y.browser.test.ts - Auditoria Final de Acessibilidade e Responsividade 390px (Lupa7)', () => {
  if (!chromeExiste) {
    console.warn(`[Lupa7] Google Chrome nao encontrado em "${CHROME_PATH}". Pulando testes de navegador.`);
    it.skip('Chrome real nao encontrado', () => {});
    return;
  }

  let browser: Browser | null = null;
  let page: Page;

  const sufixo = gerarSufixo();
  const slug = `otica-a11y-ui-${sufixo}`;
  const email = `dono-a11y-ui-${sufixo}@example.com`;
  const nomeLoja = `Ótica Acessibilidade ${sufixo}`;
  let idLoja = '';
  let idUser = '';
  let cookiesLoja = '';

  let idProd1 = '';
  let idProd2 = '';
  let idProd3 = '';
  const nomeProd1 = `Armação Solar Aviador ${sufixo}`;
  const nomeProd2 = `Armação Acetato Premium ${sufixo}`;
  const nomeProd3 = `Óculos Redondo Clássico ${sufixo}`;

  beforeAll(async () => {
    createdSlugs.push(slug);
    createdEmails.push(email);

    // 1. Cadastra a loja
    const resCad = await requisitar('/api/cadastro', {
      method: 'POST',
      body: {
        nome: 'Dono Auditoria A11y',
        nomeLoja,
        email,
        senha: 'SenhaSegura123!',
        whatsapp: '11988883333',
        slug,
        plano: 'vitrine',
      },
    });
    expect([200, 201]).toContain(resCad.status);
    cookiesLoja = extrairCookies(resCad);
    expect(cookiesLoja).toBeTruthy();

    const sqlOwner = getSqlOwner();
    const [user] = await sqlOwner`SELECT id FROM neon_auth."user" WHERE email = ${email}`;
    idUser = user.id;
    createdUserIds.push(idUser);

    const [loja] = await sqlOwner`SELECT id FROM lojas WHERE dono_user_id = ${idUser}`;
    idLoja = loja.id;
    createdLojaIds.push(idLoja);

    // Libera a loja para teste
    await liberarLojaParaTeste(sqlOwner, idLoja);

    // 2. Cadastra 3 produtos na loja
    const [p1] = await sqlOwner`
      INSERT INTO produtos (loja_id, nome, marca, descricao, preco_centavos, tipo, publico)
      VALUES (${idLoja}::uuid, ${nomeProd1}, 'Ray-Ban', 'Armação solar clássica polarizada', 49900, 'solar', 'unissex')
      RETURNING id
    `;
    idProd1 = p1.id;
    createdProductIds.push(idProd1);

    const [p2] = await sqlOwner`
      INSERT INTO produtos (loja_id, nome, marca, descricao, preco_centavos, tipo, publico)
      VALUES (${idLoja}::uuid, ${nomeProd2}, 'Vogue', 'Armação para lentes de grau em acetato leve', 38900, 'armacao_grau', 'feminino')
      RETURNING id
    `;
    idProd2 = p2.id;
    createdProductIds.push(idProd2);

    const [p3] = await sqlOwner`
      INSERT INTO produtos (loja_id, nome, marca, descricao, preco_centavos, tipo, publico)
      VALUES (${idLoja}::uuid, ${nomeProd3}, 'Oakley', 'Design vintage redondo com ponte metálica', 54000, 'solar', 'masculino')
      RETURNING id
    `;
    idProd3 = p3.id;
    createdProductIds.push(idProd3);

    // 3. Inicia Puppeteer com Chrome real no viewport de 390 x 844 px (iPhone 12/13/14)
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

    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });

    // Injeta cookies de autenticação para o domínio app.localhost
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
        try { await sqlOwner`DELETE FROM eventos_dia WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
        try { await sqlOwner`DELETE FROM creditos_movimentos WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
        try { await sqlOwner`DELETE FROM reembolso_pedidos WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
        try { await sqlOwner`DELETE FROM cobrancas WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
        try { await sqlOwner`DELETE FROM assinaturas WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
        try { await sqlOwner`DELETE FROM produto_fotos WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
        try { await sqlOwner`DELETE FROM produtos WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
        try { await sqlOwner`DELETE FROM configuracoes_loja WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
        try { await sqlOwner`DELETE FROM slugs_bloqueados WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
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
      console.error('Erro no teardown do banco em final.a11y.browser.test.ts:', err);
    } finally {
      await closeAll();
    }
  }, 30000);

  // Executa inspeções estáticas e computadas na página carregada
  async function inspecionarPagina(verificarToque = false): Promise<InspecaoA11y> {
    return page.evaluate((ehCatalogo) => {
      // (a) Largura da página e elementos estourados
      const scrollWidth = Math.max(
        document.documentElement.scrollWidth,
        document.body ? document.body.scrollWidth : 0
      );

      function temAncestralComCorte(el: Element): boolean {
        let parent = el.parentElement;
        while (parent && parent !== document.body && parent !== document.documentElement) {
          const cs = window.getComputedStyle(parent);
          const ox = cs.overflowX;
          const oy = cs.overflowY;
          const o = cs.overflow;
          const cp = cs.clipPath;
          if (
            ['hidden', 'auto', 'scroll', 'clip'].includes(ox) ||
            ['hidden', 'auto', 'scroll', 'clip'].includes(oy) ||
            ['hidden', 'auto', 'scroll', 'clip'].includes(o) ||
            (cp && cp !== 'none')
          ) {
            return true;
          }
          parent = parent.parentElement;
        }
        return false;
      }

      const estouroLargura: string[] = [];
      const todosElementos = Array.from(document.querySelectorAll('*'));
      for (const el of todosElementos) {
        const cs = window.getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        if (cs.clip === 'rect(0px, 0px, 0px, 0px)' || el.closest('[style*="clip: rect"]')) continue;
        const rect = el.getBoundingClientRect();
        if (rect.right > 390.5) {
          // Ignora elementos legitimamente cortados por um ancestral com overflow hidden/auto/scroll/clip
          if (temAncestralComCorte(el)) {
            continue;
          }
          const tag = el.tagName.toLowerCase();
          const cls = el.className && typeof el.className === 'string' ? `.${el.className.trim().replace(/\s+/g, '.')}` : '';
          estouroLargura.push(`${tag}${cls} (right: ${rect.right})`);
          if (estouroLargura.length >= 5) break;
        }
      }

      // (b) Elementos interativos sem nome acessível
      const interativos = Array.from(
        document.querySelectorAll('a, button, input, select, textarea, [role="button"]')
      );
      const elementosSemNomeAcessivel: string[] = [];

      for (const el of interativos) {
        const cs = window.getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;

        const tag = el.tagName.toLowerCase();
        const type = (el.getAttribute('type') || '').toLowerCase();
        if (tag === 'input' && type === 'hidden') continue;

        let nome = '';

        const ariaLabelledby = el.getAttribute('aria-labelledby');
        if (ariaLabelledby) {
          nome = ariaLabelledby
            .split(/\s+/)
            .map((id) => document.getElementById(id)?.textContent?.trim())
            .filter(Boolean)
            .join(' ');
        }

        if (!nome) {
          const ariaLabel = el.getAttribute('aria-label');
          if (ariaLabel && ariaLabel.trim()) nome = ariaLabel.trim();
        }

        if (!nome && (tag === 'input' || tag === 'select' || tag === 'textarea')) {
          if (el.id) {
            const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
            if (lbl && lbl.textContent?.trim()) nome = lbl.textContent.trim();
          }
          if (!nome) {
            const parentLbl = el.closest('label');
            if (parentLbl && parentLbl.textContent?.trim()) nome = parentLbl.textContent.trim();
          }
          if (!nome && (type === 'submit' || type === 'button' || type === 'reset')) {
            if ((el as HTMLInputElement).value && (el as HTMLInputElement).value.trim()) {
              nome = (el as HTMLInputElement).value.trim();
            }
          }
          if (!nome && type === 'image') {
            nome = el.getAttribute('alt')?.trim() || '';
          }
        }

        if (!nome) {
          const clone = el.cloneNode(true) as HTMLElement;
          clone.querySelectorAll('[aria-hidden="true"]').forEach((h) => h.remove());
          const texto = clone.textContent?.trim();
          if (texto) {
            nome = texto;
          } else {
            const img = el.querySelector('img[alt]');
            if (img && img.getAttribute('alt')?.trim()) {
              nome = img.getAttribute('alt')!.trim();
            }
            const svgTitle = el.querySelector('svg title');
            if (svgTitle && svgTitle.textContent?.trim()) {
              nome = svgTitle.textContent.trim();
            }
          }
        }

        if (!nome) {
          const title = el.getAttribute('title');
          if (title && title.trim()) nome = title.trim();
        }

        if (!nome && (tag === 'input' || tag === 'textarea')) {
          const ph = el.getAttribute('placeholder');
          if (ph && ph.trim()) nome = ph.trim();
        }

        if (!nome) {
          const cls = el.className && typeof el.className === 'string' ? `.${el.className.trim().replace(/\s+/g, '.')}` : '';
          elementosSemNomeAcessivel.push(`${tag}${el.id ? '#' + el.id : ''}${cls}`);
        }
      }

      // (c) Imagens sem alt
      const imgs = Array.from(document.querySelectorAll('img'));
      const imagensSemAlt: string[] = [];

      for (const img of imgs) {
        const cs = window.getComputedStyle(img);
        if (cs.display === 'none') continue;

        if (!img.hasAttribute('alt')) {
          imagensSemAlt.push(`<img> sem alt: ${img.src?.slice(0, 40)}`);
          continue;
        }

        const alt = img.getAttribute('alt') || '';
        if (alt.trim() === '') {
          const ariaHidden = img.getAttribute('aria-hidden') === 'true';
          const role = (img.getAttribute('role') || '').toLowerCase();
          const ehDecorativa = ariaHidden || role === 'presentation' || role === 'none';
          if (!ehDecorativa) {
            imagensSemAlt.push(`<img> com alt vazio sem role="presentation": ${img.src?.slice(0, 40)}`);
          }
        }
      }

      // (f) <html lang="pt-BR"> e contagem de <h1>
      const temLangPtBr = document.documentElement.getAttribute('lang') === 'pt-BR';
      const totalH1 = document.querySelectorAll('h1').length;

      // (e) Contraste AA do texto conforme fórmula WCAG 2.1
      function parseColor(str: string): { r: number; g: number; b: number; a: number } | null {
        if (!str || str === 'transparent') return null;
        const mRgba = str.match(/rgba?\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/);
        if (mRgba) {
          return {
            r: Number(mRgba[1]),
            g: Number(mRgba[2]),
            b: Number(mRgba[3]),
            a: mRgba[4] !== undefined ? Number(mRgba[4]) : 1,
          };
        }
        return null;
      }

      function srgbToLinear(c: number): number {
        const norm = c / 255;
        return norm <= 0.04045 ? norm / 12.92 : Math.pow((norm + 0.055) / 1.055, 2.4);
      }

      function relativeLuminance(rgb: { r: number; g: number; b: number }): number {
        return 0.2126 * srgbToLinear(rgb.r) + 0.7152 * srgbToLinear(rgb.g) + 0.0722 * srgbToLinear(rgb.b);
      }

      function blend(top: { r: number; g: number; b: number; a: number }, bot: { r: number; g: number; b: number; a: number }) {
        const a = top.a + bot.a * (1 - top.a);
        if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
        const r = (top.r * top.a + bot.r * bot.a * (1 - top.a)) / a;
        const g = (top.g * top.a + bot.g * bot.a * (1 - top.a)) / a;
        const b = (top.b * top.a + bot.b * bot.a * (1 - top.a)) / a;
        return { r, g, b, a };
      }

      function calcContrastRatio(
        fg: { r: number; g: number; b: number },
        bg: { r: number; g: number; b: number }
      ): number {
        const l1 = relativeLuminance(fg);
        const l2 = relativeLuminance(bg);
        const lMax = Math.max(l1, l2);
        const lMin = Math.min(l1, l2);
        return (lMax + 0.05) / (lMin + 0.05);
      }

      const violacoesContraste: Array<{
        seletor: string;
        texto: string;
        cor: string;
        fundo: string;
        razao: number;
        minimo: number;
      }> = [];

      const walker = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          if (!node.textContent || !node.textContent.trim()) return NodeFilter.FILTER_REJECT;
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          const t = parent.tagName.toLowerCase();
          if (['script', 'style', 'noscript', 'svg'].includes(t)) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        },
      });

      const nosTexto: Node[] = [];
      while (walker.nextNode()) {
        nosTexto.push(walker.currentNode);
      }

      for (const node of nosTexto) {
        const el = node.parentElement;
        if (!el) continue;

        const cs = window.getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;

        // Ignora texto sobre imagem
        let sobreImagem = false;
        let pCheck: HTMLElement | null = el;
        while (pCheck && pCheck !== document.documentElement) {
          const pCs = window.getComputedStyle(pCheck);
          if (pCs.backgroundImage && pCs.backgroundImage !== 'none' && !pCs.backgroundImage.includes('initial')) {
            sobreImagem = true;
            break;
          }
          pCheck = pCheck.parentElement;
        }
        if (sobreImagem) continue;

        // Subir os ancestrais para encontrar o fundo efetivo
        const camadasBg: Array<{ r: number; g: number; b: number; a: number }> = [];
        let curr: HTMLElement | null = el;
        while (curr && curr !== document.documentElement) {
          const cCs = window.getComputedStyle(curr);
          const parsed = parseColor(cCs.backgroundColor);
          if (parsed && parsed.a > 0) {
            camadasBg.push(parsed);
            if (parsed.a === 1) break;
          }
          curr = curr.parentElement;
        }

        // Fundo padrão de fallback
        const isEscuro = document.querySelector('.cat[data-layout="escuro"]') !== null;
        const fundoPadrao = isEscuro
          ? { r: 17, g: 19, b: 27, a: 1 }
          : { r: 250, g: 250, b: 246, a: 1 };
        camadasBg.push(fundoPadrao);

        // Composita camadas
        let fundoEfetivo = camadasBg.pop()!;
        while (camadasBg.length > 0) {
          const camada = camadasBg.pop()!;
          fundoEfetivo = blend(camada, fundoEfetivo);
        }

        const corTextoParsed = parseColor(cs.color);
        if (!corTextoParsed) continue;

        const corFinal = corTextoParsed.a < 1 ? blend(corTextoParsed, fundoEfetivo) : corTextoParsed;
        const ratio = calcContrastRatio(corFinal, fundoEfetivo);

        // Limite WCAG AA: texto grande (>= 24px ou 18.66px negrito) limite 3:1, demais 4.5:1
        const fontSize = parseFloat(cs.fontSize) || 16;
        const fontWeight = parseInt(cs.fontWeight, 10) || (cs.fontWeight === 'bold' ? 700 : 400);
        const ehGrande = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
        const limiteMinimo = ehGrande ? 3.0 : 4.5;

        if (ratio < limiteMinimo) {
          const tag = el.tagName.toLowerCase();
          const cls = el.className && typeof el.className === 'string' ? `.${el.className.trim().replace(/\s+/g, '.')}` : '';
          const seletor = `${tag}${el.id ? '#' + el.id : ''}${cls}`;
          violacoesContraste.push({
            seletor,
            texto: (node.textContent || '').trim().slice(0, 35),
            cor: cs.color,
            fundo: `rgb(${Math.round(fundoEfetivo.r)}, ${Math.round(fundoEfetivo.g)}, ${Math.round(fundoEfetivo.b)})`,
            razao: Math.round(ratio * 100) / 100,
            minimo: limiteMinimo,
          });
        }
      }

      // Ordena pelas piores razões e limita a 10
      violacoesContraste.sort((a, b) => a.razao - b.razao);
      const dezPiores = violacoesContraste.slice(0, 10);

      // (g) Alvos de toque >= 44x44 px (apenas catálogo)
      let alvosToque: InspecaoA11y['alvosToque'] | undefined;
      if (ehCatalogo) {
        const alvos = Array.from(
          document.querySelectorAll('a, button, [role="button"], input[type="button"], input[type="submit"]')
        );
        let total = 0;
        let menores = 0;
        const exemplosMenores: string[] = [];

        for (const a of alvos) {
          const cs = window.getComputedStyle(a);
          if (cs.display === 'none' || cs.visibility === 'hidden') continue;
          const rect = a.getBoundingClientRect();
          if (rect.width === 0 && rect.height === 0) continue;

          total++;
          if (rect.width < 43.5 || rect.height < 43.5) {
            menores++;
            if (exemplosMenores.length < 5) {
              const tag = a.tagName.toLowerCase();
              const cls = a.className && typeof a.className === 'string' ? `.${a.className.trim().replace(/\s+/g, '.')}` : '';
              exemplosMenores.push(`${tag}${cls} (${Math.round(rect.width)}x${Math.round(rect.height)}px)`);
            }
          }
        }

        const percentualMenores = total > 0 ? (menores / total) * 100 : 0;
        alvosToque = {
          total,
          menores,
          percentualMenores: Math.round(percentualMenores * 10) / 10,
          exemplosMenores,
        };
      }

      return {
        scrollWidth,
        estouroLargura,
        elementosSemNomeAcessivel,
        imagensSemAlt,
        temLangPtBr,
        totalH1,
        violacoesContraste: dezPiores,
        alvosToque,
      };
    }, verificarToque);
  }

  // (d) Foco visível com até 15 Tabs
  async function testarFocoVisivel(maxTabs = 15): Promise<string[]> {
    const falhasFoco: string[] = [];
    const vistos = new Set<string>();

    await page.evaluate(() => {
      window.scrollTo(0, 0);
      document.body.tabIndex = -1;
      document.body.focus();
    });

    for (let i = 0; i < maxTabs; i++) {
      await page.keyboard.press('Tab');
      await new Promise((r) => setTimeout(r, 60));

      const res = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body || el === document.documentElement) return null;

        const tag = el.tagName.toLowerCase();
        // Ignora o elemento nextjs-portal (overlay do Next em desenvolvimento) e qualquer elemento em shadow DOM do Next
        if (tag === 'nextjs-portal' || tag.startsWith('nextjs-') || Boolean(el.closest('nextjs-portal'))) {
          return null;
        }

        const root = typeof el.getRootNode === 'function' ? el.getRootNode() : null;
        if (root && root instanceof ShadowRoot) {
          const hostTag = (root.host && root.host.tagName ? root.host.tagName.toLowerCase() : '');
          if (hostTag.includes('nextjs')) {
            return null;
          }
        }

        if (el.id?.includes('nextjs') || (typeof el.className === 'string' && el.className.includes('nextjs'))) {
          return null;
        }

        const cls = el.className && typeof el.className === 'string' ? `.${el.className.trim().replace(/\s+/g, '.')}` : '';
        const seletor = `${tag}${el.id ? '#' + el.id : ''}${cls}`;

        const csFocus = window.getComputedStyle(el);
        const hasOutline =
          csFocus.outlineStyle !== 'none' &&
          csFocus.outlineStyle !== '' &&
          parseFloat(csFocus.outlineWidth) > 0 &&
          csFocus.outlineColor !== 'transparent' &&
          csFocus.outlineColor !== 'rgba(0, 0, 0, 0)';
        const hasBoxShadow =
          csFocus.boxShadow !== 'none' &&
          csFocus.boxShadow !== '' &&
          !csFocus.boxShadow.includes('rgba(0, 0, 0, 0)');

        // Verifica também se algum ancestral possui indicador visual com :focus-within (ex.: .input-group com outline/box-shadow)
        let ancestralHasIndicator = false;
        let parent = el.parentElement;
        while (parent && parent !== document.body && parent !== document.documentElement) {
          const csP = window.getComputedStyle(parent);
          const pOutline =
            csP.outlineStyle !== 'none' &&
            csP.outlineStyle !== '' &&
            parseFloat(csP.outlineWidth) > 0 &&
            csP.outlineColor !== 'transparent' &&
            csP.outlineColor !== 'rgba(0, 0, 0, 0)';
          const pBoxShadow =
            csP.boxShadow !== 'none' &&
            csP.boxShadow !== '' &&
            !csP.boxShadow.includes('rgba(0, 0, 0, 0)');
          if (pOutline || pBoxShadow) {
            ancestralHasIndicator = true;
            break;
          }
          parent = parent.parentElement;
        }

        // Compara com estado blur
        el.blur();
        const csBlur = window.getComputedStyle(el);
        const outlineDiff = csFocus.outline !== csBlur.outline || csFocus.outlineWidth !== csBlur.outlineWidth;
        const shadowDiff = csFocus.boxShadow !== csBlur.boxShadow;
        const borderDiff = csFocus.borderColor !== csBlur.borderColor;
        const bgDiff = csFocus.backgroundColor !== csBlur.backgroundColor;

        el.focus();

        const visivel = hasOutline || hasBoxShadow || outlineDiff || shadowDiff || borderDiff || bgDiff || ancestralHasIndicator;
        return { seletor, visivel };
      });

      if (res && !res.visivel) {
        if (!vistos.has(res.seletor)) {
          vistos.add(res.seletor);
          falhasFoco.push(res.seletor);
        }
      }
    }

    return falhasFoco;
  }

  describe('Auditoria das Telas Principais do Sistema', () => {
    it('Tela 1: /painel (produtos) em 390 px', async () => {
      await page.goto(`http://app.localhost:${PORT}/painel`, { waitUntil: 'networkidle0', timeout: 45000 });
      const r = await inspecionarPagina(false);
      const foco = await testarFocoVisivel();

      expect(r.scrollWidth, 'scrollWidth em /painel deve ser <= 390 px').toBeLessThanOrEqual(390);
      expect(r.estouroLargura, 'Nenhum elemento deve estourar a largura').toEqual([]);
      expect(r.elementosSemNomeAcessivel, 'Nenhum elemento interativo sem nome acessível').toEqual([]);
      expect(r.imagensSemAlt, 'Todas as imagens com alt').toEqual([]);
      expect(foco, 'Foco visível em todos os elementos focados').toEqual([]);
      expect(r.violacoesContraste, 'Contraste AA em todos os textos').toEqual([]);
      expect(r.temLangPtBr, '<html lang="pt-BR">').toBe(true);
      expect(r.totalH1, 'Exatamente um <h1> por tela').toBe(1);
    });

    it('Tela 2: /painel/indicadores em 390 px', async () => {
      await page.goto(`http://app.localhost:${PORT}/painel/indicadores`, { waitUntil: 'networkidle0', timeout: 45000 });
      const r = await inspecionarPagina(false);
      const foco = await testarFocoVisivel();

      expect(r.scrollWidth, 'scrollWidth em /painel/indicadores deve ser <= 390 px').toBeLessThanOrEqual(390);
      expect(r.estouroLargura).toEqual([]);
      expect(r.elementosSemNomeAcessivel).toEqual([]);
      expect(r.imagensSemAlt).toEqual([]);
      expect(foco).toEqual([]);
      expect(r.violacoesContraste).toEqual([]);
      expect(r.temLangPtBr).toBe(true);
      expect(r.totalH1).toBe(1);
    });

    it('Tela 3: /painel/configuracoes em 390 px', async () => {
      await page.goto(`http://app.localhost:${PORT}/painel/configuracoes`, { waitUntil: 'networkidle0', timeout: 45000 });
      const r = await inspecionarPagina(false);
      const foco = await testarFocoVisivel();

      expect(r.scrollWidth, 'scrollWidth em /painel/configuracoes deve ser <= 390 px').toBeLessThanOrEqual(390);
      expect(r.estouroLargura).toEqual([]);
      expect(r.elementosSemNomeAcessivel).toEqual([]);
      expect(r.imagensSemAlt).toEqual([]);
      expect(foco).toEqual([]);
      expect(r.violacoesContraste).toEqual([]);
      expect(r.temLangPtBr).toBe(true);
      expect(r.totalH1).toBe(1);
    });

    it('Tela 4: /painel/plano-e-cobranca em 390 px', async () => {
      await page.goto(`http://app.localhost:${PORT}/painel/plano-e-cobranca`, { waitUntil: 'networkidle0', timeout: 45000 });
      const r = await inspecionarPagina(false);
      const foco = await testarFocoVisivel();

      expect(r.scrollWidth, 'scrollWidth em /painel/plano-e-cobranca deve ser <= 390 px').toBeLessThanOrEqual(390);
      expect(r.estouroLargura).toEqual([]);
      expect(r.elementosSemNomeAcessivel).toEqual([]);
      expect(r.imagensSemAlt).toEqual([]);
      expect(foco).toEqual([]);
      expect(r.violacoesContraste).toEqual([]);
      expect(r.temLangPtBr).toBe(true);
      expect(r.totalH1).toBe(1);
    });

    it('Tela 5: /painel/endereco em 390 px', async () => {
      await page.goto(`http://app.localhost:${PORT}/painel/endereco`, { waitUntil: 'networkidle0', timeout: 45000 });
      const r = await inspecionarPagina(false);
      const foco = await testarFocoVisivel();

      expect(r.scrollWidth, 'scrollWidth em /painel/endereco deve ser <= 390 px').toBeLessThanOrEqual(390);
      expect(r.estouroLargura).toEqual([]);
      expect(r.elementosSemNomeAcessivel).toEqual([]);
      expect(r.imagensSemAlt).toEqual([]);
      expect(foco).toEqual([]);
      expect(r.violacoesContraste).toEqual([]);
      expect(r.temLangPtBr).toBe(true);
      expect(r.totalH1).toBe(1);

      expect(await page.$eval('.pn-endereco-link', (el) => el.getAttribute('href'))).toBe(`http://${slug}.localhost:3000`);
      await page.locator('#novoSlug').fill(slug);
      await page.waitForFunction(() => document.getElementById('estado-slug')?.textContent?.includes('igual ao atual'));
      await page.locator('#novoSlug').fill(`nova-${slug}`);
      await page.waitForFunction(() => document.getElementById('estado-slug')?.textContent?.includes('Endereço disponível'));
      expect(await page.$eval('main button[type="submit"]', (el) => (el as HTMLButtonElement).disabled)).toBe(true);
      await page.click('#confirmacao');
      expect(await page.$eval('main button[type="submit"]', (el) => (el as HTMLButtonElement).disabled)).toBe(false);
      await page.locator('#novoSlug').fill('app');
      await page.waitForFunction(() => document.getElementById('estado-slug')?.textContent?.includes('reservado'));
      expect(await page.$eval('main button[type="submit"]', (el) => (el as HTMLButtonElement).disabled)).toBe(true);
    });

    it('Tela 6: /cadastro em 390 px', async () => {
      await page.goto(`http://app.localhost:${PORT}/cadastro`, { waitUntil: 'networkidle0', timeout: 45000 });
      const r = await inspecionarPagina(false);
      const foco = await testarFocoVisivel();

      expect(r.scrollWidth, 'scrollWidth em /cadastro deve ser <= 390 px').toBeLessThanOrEqual(390);
      expect(r.estouroLargura).toEqual([]);
      expect(r.elementosSemNomeAcessivel).toEqual([]);
      expect(r.imagensSemAlt).toEqual([]);
      expect(foco).toEqual([]);
      expect(r.violacoesContraste).toEqual([]);
      expect(r.temLangPtBr).toBe(true);
      expect(r.totalH1).toBe(1);
    });

    it('Tela 7: Landing page (host localhost) em 390 px', async () => {
      await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle0', timeout: 45000 });
      const r = await inspecionarPagina(false);
      const foco = await testarFocoVisivel();

      expect(r.scrollWidth, 'scrollWidth na landing page deve ser <= 390 px').toBeLessThanOrEqual(390);
      expect(r.estouroLargura).toEqual([]);
      expect(r.elementosSemNomeAcessivel).toEqual([]);
      expect(r.imagensSemAlt).toEqual([]);
      expect(foco).toEqual([]);
      expect(r.violacoesContraste).toEqual([]);
      expect(r.temLangPtBr).toBe(true);
      expect(r.totalH1).toBe(1);
    });

    it('Tela 8: /termos em 390 px', async () => {
      await page.goto(`http://localhost:${PORT}/termos`, { waitUntil: 'networkidle0', timeout: 45000 });
      const r = await inspecionarPagina(false);
      const foco = await testarFocoVisivel();

      expect(r.scrollWidth, 'scrollWidth em /termos deve ser <= 390 px').toBeLessThanOrEqual(390);
      expect(r.estouroLargura).toEqual([]);
      expect(r.elementosSemNomeAcessivel).toEqual([]);
      expect(r.imagensSemAlt).toEqual([]);
      expect(foco).toEqual([]);
      expect(r.violacoesContraste).toEqual([]);
      expect(r.temLangPtBr).toBe(true);
      expect(r.totalH1).toBe(1);
    });

    it('Tela 9: /privacidade em 390 px', async () => {
      await page.goto(`http://localhost:${PORT}/privacidade`, { waitUntil: 'networkidle0', timeout: 45000 });
      const r = await inspecionarPagina(false);
      const foco = await testarFocoVisivel();

      expect(r.scrollWidth, 'scrollWidth em /privacidade deve ser <= 390 px').toBeLessThanOrEqual(390);
      expect(r.estouroLargura).toEqual([]);
      expect(r.elementosSemNomeAcessivel).toEqual([]);
      expect(r.imagensSemAlt).toEqual([]);
      expect(foco).toEqual([]);
      expect(r.violacoesContraste).toEqual([]);
      expect(r.temLangPtBr).toBe(true);
      expect(r.totalH1).toBe(1);
    });

    it('Tela 10: /reembolso em 390 px', async () => {
      await page.goto(`http://localhost:${PORT}/reembolso`, { waitUntil: 'networkidle0', timeout: 45000 });
      const r = await inspecionarPagina(false);
      const foco = await testarFocoVisivel();

      expect(r.scrollWidth, 'scrollWidth em /reembolso deve ser <= 390 px').toBeLessThanOrEqual(390);
      expect(r.estouroLargura).toEqual([]);
      expect(r.elementosSemNomeAcessivel).toEqual([]);
      expect(r.imagensSemAlt).toEqual([]);
      expect(foco).toEqual([]);
      expect(r.violacoesContraste).toEqual([]);
      expect(r.temLangPtBr).toBe(true);
      expect(r.totalH1).toBe(1);
    });

    it('Tela 11: Catálogo público home (host <slug>.localhost) em 390 px', async () => {
      await page.goto(`http://${slug}.localhost:${PORT}/`, { waitUntil: 'networkidle0', timeout: 45000 });
      const r = await inspecionarPagina(true);
      const foco = await testarFocoVisivel();

      expect(r.scrollWidth, 'scrollWidth no catálogo home deve ser <= 390 px').toBeLessThanOrEqual(390);
      expect(r.estouroLargura).toEqual([]);
      expect(r.elementosSemNomeAcessivel).toEqual([]);
      expect(r.imagensSemAlt).toEqual([]);
      expect(foco).toEqual([]);
      expect(r.violacoesContraste).toEqual([]);
      expect(r.temLangPtBr).toBe(true);
      expect(r.totalH1, 'Catálogo home deve ter exatamente um <h1>').toBe(1);

      // (g) Alvos de toque >= 44x44 px (falha só se mais de 20% forem menores)
      expect(r.alvosToque?.percentualMenores || 0, `Alvos de toque menores: ${r.alvosToque?.percentualMenores}% (máximo permitido: 20%)`).toBeLessThanOrEqual(20);
    });

    it('Tela 12: Página de produto da loja (host <slug>.localhost/p/<id>) em 390 px', async () => {
      await page.goto(`http://${slug}.localhost:${PORT}/p/${idProd1}`, { waitUntil: 'networkidle0', timeout: 45000 });
      const r = await inspecionarPagina(true);
      const foco = await testarFocoVisivel();

      expect(r.scrollWidth, 'scrollWidth na página de produto deve ser <= 390 px').toBeLessThanOrEqual(390);
      expect(r.estouroLargura).toEqual([]);
      expect(r.elementosSemNomeAcessivel).toEqual([]);
      expect(r.imagensSemAlt).toEqual([]);
      expect(foco).toEqual([]);
      expect(r.violacoesContraste).toEqual([]);
      expect(r.temLangPtBr).toBe(true);
      expect(r.totalH1, 'Página de produto deve ter exatamente um <h1>').toBe(1);

      expect(r.alvosToque?.percentualMenores || 0, `Alvos de toque menores: ${r.alvosToque?.percentualMenores}% (máximo permitido: 20%)`).toBeLessThanOrEqual(20);
    });

    it('Tela 13: Página 404 de loja inexistente em 390 px', async () => {
      const slugInexistente = `loja-nao-existe-${sufixo}`;
      await page.goto(`http://${slugInexistente}.localhost:${PORT}/`, { waitUntil: 'networkidle0', timeout: 45000 });
      const r = await inspecionarPagina(false);
      const foco = await testarFocoVisivel();

      try {
        if (!fs.existsSync('docs/historico/prints-f6')) {
          fs.mkdirSync('docs/historico/prints-f6', { recursive: true });
        }
        await page.screenshot({ path: 'docs/historico/prints-f6/404-foco-390.png' });
      } catch {}

      expect(r.scrollWidth, 'scrollWidth na página 404 deve ser <= 390 px').toBeLessThanOrEqual(390);
      expect(r.estouroLargura).toEqual([]);
      expect(r.elementosSemNomeAcessivel).toEqual([]);
      expect(r.imagensSemAlt).toEqual([]);
      expect(foco).toEqual([]);
      expect(r.violacoesContraste).toEqual([]);
      expect(r.temLangPtBr).toBe(true);
      expect(r.totalH1, 'Página 404 deve ter exatamente um <h1>').toBe(1);
    });
  });

  describe('Auditoria das 10 Variações de Layout do Catálogo Público', () => {
    for (const layoutId of LAYOUTS) {
      it(`Layout "${layoutId}": repetição de (a) scrollWidth, (d) foco, (e) contraste e (g) alvos de toque na home e no produto`, async () => {
        // Altera layout via API (tenta POST e depois PUT conforme especificação)
        const resPost = await requisitar('/api/configuracoes', {
          method: 'POST',
          cookies: cookiesLoja,
          body: { layout: layoutId },
        });

        // Se POST retornar 405 (pois rota oficial usa PUT), usa PUT
        if (resPost.status !== 200) {
          await requisitar('/api/configuracoes', {
            method: 'PUT',
            cookies: cookiesLoja,
            body: { layout: layoutId },
          });
        }

        // Garante no banco para isolamento completo do teste
        const sqlOwner = getSqlOwner();
        await sqlOwner`
          UPDATE configuracoes_loja
          SET layout = ${layoutId}
          WHERE loja_id = ${idLoja}::uuid
        `;

        // 1. Home com o layout
        await page.goto(`http://${slug}.localhost:${PORT}/`, { waitUntil: 'networkidle0', timeout: 45000 });
        const rHome = await inspecionarPagina(true);
        const focoHome = await testarFocoVisivel(10);

        expect(rHome.scrollWidth, `[Layout ${layoutId}] Home scrollWidth deve ser <= 390 px`).toBeLessThanOrEqual(390);
        expect(rHome.estouroLargura, `[Layout ${layoutId}] Nenhum elemento estourando na Home`).toEqual([]);
        expect(focoHome, `[Layout ${layoutId}] Foco visível na Home`).toEqual([]);
        expect(rHome.violacoesContraste, `[Layout ${layoutId}] Contraste AA na Home`).toEqual([]);
        expect(
          rHome.alvosToque?.percentualMenores || 0,
          `[Layout ${layoutId}] Alvos de toque na Home: ${rHome.alvosToque?.percentualMenores}% (máx: 20%)`
        ).toBeLessThanOrEqual(20);

        // 2. Produto com o layout
        await page.goto(`http://${slug}.localhost:${PORT}/p/${idProd1}`, { waitUntil: 'networkidle0', timeout: 45000 });
        const rProd = await inspecionarPagina(true);
        const focoProd = await testarFocoVisivel(10);

        expect(rProd.scrollWidth, `[Layout ${layoutId}] Produto scrollWidth deve ser <= 390 px`).toBeLessThanOrEqual(390);
        expect(rProd.estouroLargura, `[Layout ${layoutId}] Nenhum elemento estourando no Produto`).toEqual([]);
        expect(focoProd, `[Layout ${layoutId}] Foco visível no Produto`).toEqual([]);
        expect(rProd.violacoesContraste, `[Layout ${layoutId}] Contraste AA no Produto`).toEqual([]);
        expect(
          rProd.alvosToque?.percentualMenores || 0,
          `[Layout ${layoutId}] Alvos de toque no Produto: ${rProd.alvosToque?.percentualMenores}% (máx: 20%)`
        ).toBeLessThanOrEqual(20);
      });
    }
  });
});
