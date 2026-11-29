import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getSqlOwner, closeAll } from '@provotica/db';
import { liberarLojaParaTeste } from './helpers/assinatura';

const PORT = Number(process.env.TEST_SERVER_PORT);
if (!PORT) {
  throw new Error('Servidor de teste nao iniciado: rode os testes pelo vitest do apps/web.');
}

const BASE_URL = `http://127.0.0.1:${PORT}`;

const createdLojaIds: string[] = [];
const createdSlugs: string[] = [];

function gerarSufixo(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).substring(2, 6)}`;
}

async function requisitar(
  caminho: string,
  opcoes: {
    method?: string;
    host?: string;
    headers?: Record<string, string>;
  } = {}
): Promise<Response> {
  const host = opcoes.host || `localhost:${PORT}`;
  const url = `${BASE_URL}${caminho}`;
  const headers: Record<string, string> = {
    Host: host,
    'x-forwarded-host': host,
    Origin: 'http://localhost:3000',
    ...(opcoes.headers || {}),
  };

  return fetch(url, {
    method: opcoes.method || 'GET',
    headers,
    redirect: 'manual',
  });
}

describe('Testes de Produção HTTP (Producao)', () => {
  const sufixo = gerarSufixo();
  const slugLoja = `otica-prod-${sufixo}`;
  let idLoja = '';

  beforeAll(async () => {
    const sqlOwner = getSqlOwner();
    const [loja] = await sqlOwner`
      INSERT INTO lojas (slug, nome, whatsapp)
      VALUES (${slugLoja}, ${'Ótica Produção ' + sufixo}, '11999998888')
      RETURNING id
    `;
    idLoja = loja.id;
    createdLojaIds.push(idLoja);
    createdSlugs.push(slugLoja);

    await sqlOwner`
      INSERT INTO configuracoes_loja (loja_id, layout, cor_principal)
      VALUES (${idLoja}::uuid, 'classico', '#002BFD')
      ON CONFLICT (loja_id) DO NOTHING
    `;

    await liberarLojaParaTeste(sqlOwner, idLoja);
  });

  afterAll(async () => {
    try {
      const sqlOwner = getSqlOwner();
      if (createdLojaIds.length > 0) {
        await sqlOwner`DELETE FROM assinaturas WHERE loja_id IN ${sqlOwner(createdLojaIds)}`;
        await sqlOwner`DELETE FROM configuracoes_loja WHERE loja_id IN ${sqlOwner(createdLojaIds)}`;
        await sqlOwner`DELETE FROM lojas WHERE id IN ${sqlOwner(createdLojaIds)}`;
      }
    } catch (err) {
      console.error('Erro na limpeza do banco:', err);
    } finally {
      await closeAll();
    }
  });

  describe('Cabeçalhos de segurança (next.config.ts headers)', () => {
    it('deve incluir cabecalhos obrigatorios na resposta da landing page', async () => {
      const res = await requisitar('/', {
        host: `localhost:${PORT}`,
      });
      expect(res.status).toBe(200);

      const hsts = res.headers.get('strict-transport-security');
      expect(hsts).toBeTruthy();
      expect(hsts).toContain('max-age=63072000');
      expect(hsts).toContain('includeSubDomains');

      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
      expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
      expect(res.headers.get('x-frame-options')).toBe('SAMEORIGIN');

      const perm = res.headers.get('permissions-policy');
      expect(perm).toBeTruthy();
      expect(perm).toContain('camera=(self)');

      expect(res.headers.get('cross-origin-opener-policy')).toBe('same-origin');

      const csp = res.headers.get('content-security-policy-report-only');
      expect(csp).toBeTruthy();
      expect(csp).toContain('wasm-unsafe-eval');
    });

    it('deve incluir cabecalhos obrigatorios no painel (app.localhost)', async () => {
      const res = await requisitar('/entrar', {
        host: `app.localhost:${PORT}`,
      });
      expect(res.status).toBe(200);

      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
      expect(res.headers.get('x-frame-options')).toBe('SAMEORIGIN');

      const perm = res.headers.get('permissions-policy');
      expect(perm).toBeTruthy();
      expect(perm).toContain('camera=(self)');

      const csp = res.headers.get('content-security-policy-report-only');
      expect(csp).toBeTruthy();
      expect(csp).toContain('wasm-unsafe-eval');
    });

    it('deve incluir cabecalhos obrigatorios no catalogo da loja com camera habilitada', async () => {
      const res = await requisitar('/', {
        host: `${slugLoja}.localhost:${PORT}`,
      });
      expect(res.status).toBe(200);

      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
      const perm = res.headers.get('permissions-policy');
      expect(perm).toBeTruthy();
      expect(perm).toContain('camera=(self)');
      expect(perm).not.toBe('camera=()');

      const csp = res.headers.get('content-security-policy-report-only');
      expect(csp).toBeTruthy();
      expect(csp).toContain('wasm-unsafe-eval');
    });
  });

  describe('Rotas especiais de producao (/robots.txt, /icon e 404)', () => {
    it('mantém o destino do lojista no login quando painel e site compartilham o host Vercel', async () => {
      const res = await requisitar('/painel/contratar', { host: 'provotica.vercel.app' });
      expect(res.status).toBe(307);
      const destino = new URL(res.headers.get('location') ?? '/', BASE_URL);
      expect(destino.pathname).toBe('/entrar');
      expect(destino.searchParams.get('proximo')).toBe('/painel/contratar');
    });

    it('serve os arquivos locais do provador no servidor de testes', async () => {
      for (const caminho of [
        '/tryon/face_landmarker.task',
        '/tryon/worker.js',
        '/tryon/worker-cabelo.js',
        '/tryon/wasm/vision_wasm_internal.wasm',
      ]) {
        const res = await requisitar(caminho, { method: 'HEAD' });
        expect(res.status, caminho).toBe(200);
      }
    });

    it('/robots.txt deve responder 200 e bloquear /painel e /api', async () => {
      const res = await requisitar('/robots.txt', {
        host: `localhost:${PORT}`,
      });
      expect(res.status).toBe(200);
      const texto = await res.text();
      expect(texto).toContain('Disallow: /painel');
      expect(texto).toContain('Disallow: /api');
    });

    it('rota inexistente deve devolver 404 com pagina de marca e sem vazar stack', async () => {
      const res = await requisitar('/rota-completamente-inexistente-404-teste', {
        host: `localhost:${PORT}`,
      });
      expect(res.status).toBe(404);
      const texto = await res.text();
      expect(texto).toContain('Não achamos essa página');
      // Nao deve vazar detalhes internos ou stack trace
      expect(texto).not.toContain('webpack-internal');
      expect(texto).not.toContain('Error:');
      expect(texto).not.toContain('/Users/');
    });

    it('/icon deve responder 200 com imagem', async () => {
      const res = await requisitar('/icon', {
        host: `localhost:${PORT}`,
      });
      expect(res.status).toBe(200);
      const contentType = res.headers.get('content-type') || '';
      expect(contentType).toMatch(/image\//);
    });
  });
});
