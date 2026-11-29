import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
import { getSqlOwner, closeAll } from '@provotica/db';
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
const createdProductIds: string[] = [];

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

function obterDataFormatada(diasAtras: number): string {
  const agoraSP = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
  agoraSP.setDate(agoraSP.getDate() - diasAtras);
  const ano = agoraSP.getFullYear();
  const mes = String(agoraSP.getMonth() + 1).padStart(2, '0');
  const dia = String(agoraSP.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

const chromeExiste = fs.existsSync(CHROME_PATH);

describe('Fase 6: Testes Visuais no Navegador Real (Chrome/Puppeteer - Painel Indicadores)', () => {
  if (!chromeExiste) {
    console.warn(`[Painel] Google Chrome nao encontrado em "${CHROME_PATH}". Pulando testes de navegador.`);
    it.skip('Chrome real nao encontrado', () => {});
    return;
  }

  let browser: Browser | null = null;
  let page: Page;

  const sufixo = gerarSufixo();
  const slug = `otica-ind-ui-${sufixo}`;
  const email = `dono-ind-ui-${sufixo}@example.com`;
  const nomeLoja = `Ótica Indicadores UI ${sufixo}`;
  let cookiesLoja = '';
  let idLoja = '';
  let idUser = '';
  let idProduto1 = '';

  beforeAll(async () => {
    createdSlugs.push(slug);
    createdEmails.push(email);

    const sqlOwner = getSqlOwner();

    // Garante tabela eventos_dia para o teste
    await sqlOwner`
      CREATE TABLE IF NOT EXISTS eventos_dia (
        loja_id uuid NOT NULL REFERENCES lojas(id) ON DELETE CASCADE,
        dia date NOT NULL,
        tipo text NOT NULL,
        produto_id uuid REFERENCES produtos(id) ON DELETE CASCADE,
        termo text,
        quantidade int NOT NULL DEFAULT 1
      )
    `;

    // 1. Cadastra loja para obter sessao real
    const resCad = await requisitar('/api/cadastro', {
      method: 'POST',
      body: {
        nome: 'Dono Interface Indicadores',
        nomeLoja,
        email,
        senha: 'SenhaForte123!',
        whatsapp: '11977770001',
        slug,
        plano: 'vitrine',
      },
    });
    expect(resCad.status).toBeOneOf([200, 201]);
    cookiesLoja = extrairCookies(resCad);
    expect(cookiesLoja).toBeTruthy();

    const users = await sqlOwner`SELECT id FROM neon_auth."user" WHERE email = ${email}`;
    idUser = users[0].id;
    createdUserIds.push(idUser);
    const lojas = await sqlOwner`SELECT id FROM lojas WHERE dono_user_id = ${idUser}`;
    idLoja = lojas[0].id;
    createdLojaIds.push(idLoja);

    // Libera loja para teste (plano ativo)
    await liberarLojaParaTeste(sqlOwner, idLoja);

    // 2. Inicia Puppeteer com Chrome real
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
        try { await sqlOwner`DELETE FROM eventos_dia WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
        try { await sqlOwner`DELETE FROM assinaturas WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
        try { await sqlOwner`DELETE FROM produtos WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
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

  it('1. Tela /painel/indicadores no estado vazio (loja nova sem eventos) em 390 px', async () => {
    const urlIndicadores = `http://app.localhost:${PORT}/painel/indicadores`;
    await page.goto(urlIndicadores, { waitUntil: 'networkidle0', timeout: 45000 });

    // 1. Verifica scrollWidth do documento <= 390 px (sem rolagem horizontal)
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth, 'scrollWidth em /painel/indicadores deve ser <= 390 px').toBeLessThanOrEqual(390);

    // 2. Nenhum elemento estourando largura horizontal (> 390.5 px)
    const violacoesLargura = await page.evaluate(() => {
      const violacoes: string[] = [];
      const todos = document.querySelectorAll('*');
      for (const el of todos) {
        const style = window.getComputedStyle(el);
        if (style.clip === 'rect(0px, 0px, 0px, 0px)' || el.closest('[style*="clip: rect"]')) {
          continue;
        }
        const rect = el.getBoundingClientRect();
        if (rect.right > 390.5) {
          violacoes.push(`${el.tagName}.${el.className} (right: ${rect.right})`);
        }
      }
      return violacoes;
    });
    expect(violacoesLargura, 'Nenhum elemento deve estourar a largura de 390 px').toEqual([]);

    // 3. Verifica presenca do texto acolhedor de estado vazio
    const textoPagina = await page.evaluate(() => document.body.innerText);
    expect(textoPagina).toContain('Seu catálogo ainda está aguardando as primeiras visitas');

    // 4. Verifica presenca do botao de copiar URL do catalogo
    const temBotaoCopiar = await page.evaluate(() => {
      const botoes = Array.from(document.querySelectorAll('button'));
      return botoes.some((b) => b.innerText.toLowerCase().includes('copiar url'));
    });
    expect(temBotaoCopiar, 'Botão Copiar URL do catálogo deve estar presente').toBe(true);

    // 5. Verifica ausencia absoluta de botao de zerar estatisticas
    const temBotaoZerar = await page.evaluate(() => {
      const botoes = Array.from(document.querySelectorAll<HTMLElement>('button, a'));
      return botoes.some(
        (b) =>
          b.innerText.toLowerCase().includes('zerar') ||
          b.innerText.toLowerCase().includes('limpar estatísticas') ||
          b.innerText.toLowerCase().includes('resetar')
      );
    });
    expect(temBotaoZerar, 'NÃO deve existir nenhum botão de zerar estatísticas').toBe(false);

    // 6. Verifica texto de privacidade curto no rodape
    expect(textoPagina).toContain(
      'Os números são anônimos: não guardamos IP, rosto, vídeo nem dados pessoais de quem visita.'
    );
  });

  it('2. Tela /painel/indicadores com dados reais em 390 px: KPIs, grafico, ranking e uso do plano', async () => {
    const sqlOwner = getSqlOwner();
    const hoje = obterDataFormatada(0);

    // Cria produto e eventos para a loja
    const prod = await sqlOwner`
      INSERT INTO produtos (loja_id, nome, descricao, preco_centavos)
      VALUES (${idLoja}::uuid, 'Armação Urbana Metal UI', 'Modelo teste UI', 49900)
      RETURNING id
    `;
    idProduto1 = prod[0].id;
    createdProductIds.push(idProduto1);

    await sqlOwner`
      INSERT INTO eventos_dia (loja_id, dia, tipo, produto_id, termo, quantidade)
      VALUES
        (${idLoja}::uuid, ${hoje}::date, 'visita', NULL, NULL, 42),
        (${idLoja}::uuid, ${hoje}::date, 'produto_visto', ${idProduto1}::uuid, NULL, 28),
        (${idLoja}::uuid, ${hoje}::date, 'prova_camera', ${idProduto1}::uuid, NULL, 14),
        (${idLoja}::uuid, ${hoje}::date, 'prova_foto', ${idProduto1}::uuid, NULL, 7),
        (${idLoja}::uuid, ${hoje}::date, 'quero_este', ${idProduto1}::uuid, NULL, 5),
        (${idLoja}::uuid, ${hoje}::date, 'favorito', ${idProduto1}::uuid, NULL, 12),
        (${idLoja}::uuid, ${hoje}::date, 'compartilhamento', ${idProduto1}::uuid, NULL, 6),
        (${idLoja}::uuid, ${hoje}::date, 'busca_sem_resultado', NULL, 'armação aviador', 8)
    `;

    const urlIndicadores = `http://app.localhost:${PORT}/painel/indicadores`;
    await page.goto(urlIndicadores, { waitUntil: 'networkidle0', timeout: 45000 });

    // 1. Verifica scrollWidth <= 390 px
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth, 'scrollWidth com dados em 390 px deve ser <= 390 px').toBeLessThanOrEqual(390);

    // 2. Nenhum elemento estourando largura
    const violacoesLargura = await page.evaluate(() => {
      const violacoes: string[] = [];
      const todos = document.querySelectorAll('*');
      for (const el of todos) {
        const style = window.getComputedStyle(el);
        if (style.clip === 'rect(0px, 0px, 0px, 0px)' || el.closest('[style*="clip: rect"]')) {
          continue;
        }
        const rect = el.getBoundingClientRect();
        if (rect.right > 390.5) {
          violacoes.push(`${el.tagName}.${el.className} (right: ${rect.right})`);
        }
      }
      return violacoes;
    });
    expect(violacoesLargura, 'Nenhum elemento deve estourar a largura').toEqual([]);

    // 3. Verifica presenca dos cartoes de KPI
    const conteudo = await page.evaluate(() => document.body.innerText);
    expect(conteudo).toContain('Visitas ao catálogo');
    expect(conteudo).toContain('Armações vistas');
    expect(conteudo).toContain('Provas ao vivo');
    expect(conteudo).toContain('Provas por foto');
    expect(conteudo).toContain('Cliques em "Quero este"');
    expect(conteudo).toContain('Cliques no botão do WhatsApp');
    expect(conteudo).not.toContain('Conversas iniciadas');
    expect(conteudo).toContain('Taxa de conversão');
    expect(conteudo).toContain('Favoritos');
    expect(conteudo).toContain('Compartilhamentos');

    // 4. Verifica presenca do SVG do grafico com atributos de acessibilidade
    const temSvg = await page.evaluate(() => {
      const svg = document.querySelector('svg[aria-labelledby="grafico-titulo grafico-desc"]');
      return !!svg;
    });
    expect(temSvg, 'SVG com título e aria-label deve estar presente').toBe(true);

    // 5. Verifica ranking de modelos
    expect(conteudo).toContain('Armação Urbana Metal UI');

    // 6. Verifica bloco de buscas sem resultado
    expect(conteudo).toContain('armação aviador');

    // 7. Verifica bloco de uso do plano e barra de progresso
    expect(conteudo).toContain('Uso do plano');
    const temProgressBar = await page.evaluate(() => {
      return !!document.querySelector('[role="progressbar"]');
    });
    expect(temProgressBar, 'Plano sem limite não deve mostrar uma barra de capacidade').toBe(false);
    expect(conteudo).toContain('sem limite');

    // 8. Teste de interacao com seletor de periodo: clica no botao de 7 dias
    const clicou7dias = await page.evaluate(() => {
      const botoes = Array.from(document.querySelectorAll('button'));
      const btn7 = botoes.find((b) => b.innerText.includes('7 dias'));
      if (btn7) {
        btn7.click();
        return true;
      }
      return false;
    });
    expect(clicou7dias, 'Botão de 7 dias deve ser clicável').toBe(true);

    // Aguarda atualizacao de URL e estado
    await page.waitForFunction(() => window.location.search.includes('dias=7'), { timeout: 10000 });

    const btn7Ativo = await page.evaluate(() => {
      const botoes = Array.from(document.querySelectorAll('button'));
      const btn7 = botoes.find((b) => b.innerText.includes('7 dias'));
      return btn7?.getAttribute('aria-pressed') === 'true';
    });
    expect(btn7Ativo, 'Botão 7 dias deve ter aria-pressed="true"').toBe(true);

    // 9. Garante que mesmo com dados nao existe botao de zerar
    const temBotaoZerar = await page.evaluate(() => {
      const botoes = Array.from(document.querySelectorAll<HTMLElement>('button, a'));
      return botoes.some(
        (b) =>
          b.innerText.toLowerCase().includes('zerar') ||
          b.innerText.toLowerCase().includes('limpar estatísticas') ||
          b.innerText.toLowerCase().includes('resetar')
      );
    });
    expect(temBotaoZerar, 'NÃO deve existir nenhum botão de zerar estatísticas').toBe(false);
  });

  it('mantém a lista longa de armações sem visitas rolável em 390 px', async () => {
    await getSqlOwner()`
      INSERT INTO produtos (loja_id, nome)
      SELECT ${idLoja}::uuid, 'Armação sem visita ' || lpad(n::text, 2, '0')
      FROM generate_series(1, 60) AS n
    `;
    await page.goto(`http://app.localhost:${PORT}/painel/indicadores`, { waitUntil: 'networkidle0' });
    const lista = await page.evaluate(() => {
      const titulo = Array.from(document.querySelectorAll('main h2')).find((h) => h.textContent === 'Armações sem visitas');
      const ul = titulo?.parentElement?.querySelector('ul');
      if (!ul) return null;
      ul.scrollTop = ul.scrollHeight;
      return {
        itens: ul.querySelectorAll('li').length,
        altura: ul.clientHeight,
        rolou: ul.scrollTop > 0,
        ultimo: ul.lastElementChild?.textContent,
      };
    });
    expect(lista?.itens).toBe(60);
    expect(lista?.altura).toBeLessThanOrEqual(280);
    expect(lista?.rolou).toBe(true);
    expect(lista?.ultimo).toBe('Armação sem visita 60');
  });
});
