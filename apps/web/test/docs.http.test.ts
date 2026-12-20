import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { subirServidor, type Servidor } from './helpers/servidor';

let servidorProprio: Servidor | null = null;
let porta = Number(process.env.TEST_SERVER_PORT || process.env.TEST_PORT || 3166);
let baseUrl = `http://127.0.0.1:${porta}`;

async function requisitar(
  caminho: string,
  opcoes: { host?: string } = {},
): Promise<Response> {
  const host = opcoes.host || `localhost:${porta}`;
  return fetch(`${baseUrl}${caminho}`, {
    method: 'GET',
    headers: {
      Host: host,
      'x-forwarded-host': host,
    },
    redirect: 'manual',
  });
}

beforeAll(async () => {
  if (!process.env.TEST_SERVER_PORT) {
    porta = Number(process.env.TEST_PORT || 3166);
    servidorProprio = await subirServidor({
      porta,
      env: { NEXT_DIST_DIR: '.next-test-docs' },
    });
    baseUrl = servidorProprio.baseUrl;
  } else {
    porta = Number(process.env.TEST_SERVER_PORT);
    baseUrl = `http://127.0.0.1:${porta}`;
  }
}, 120_000);

afterAll(async () => {
  if (servidorProprio) {
    await servidorProprio.parar();
  }
}, 30_000);

const PAGINAS: Array<{ caminho: string; subdomPath: string; titulo: string }> = [
  { caminho: '/docs', subdomPath: '/', titulo: 'Sua primeira chamada em 5 minutos' },
  { caminho: '/docs/autenticacao', subdomPath: '/autenticacao', titulo: 'Autenticação' },
  { caminho: '/docs/api', subdomPath: '/api', titulo: 'Referência da API' },
  { caminho: '/docs/webhooks', subdomPath: '/webhooks', titulo: 'Webhooks' },
  { caminho: '/docs/fotos', subdomPath: '/fotos', titulo: 'Requisitos das fotos' },
  { caminho: '/docs/limites', subdomPath: '/limites', titulo: 'Limites, erros e versões' },
  { caminho: '/docs/embed', subdomPath: '/embed', titulo: 'Guia do embed' },
  { caminho: '/docs/integracoes', subdomPath: '/integracoes', titulo: 'Integrações prontas' },
  { caminho: '/docs/sdks', subdomPath: '/sdks', titulo: 'SDKs e exemplos' },
];

describe('Documentação para Desenvolvedores v1 (HTTP)', () => {
  it('serve todas as 9 páginas em /docs/* com status 200, sidebar em 4 grupos, badge v1 e links Console / Criar chave', async () => {
    for (const pagina of PAGINAS) {
      const res = await requisitar(pagina.caminho);
      expect(res.status, pagina.caminho).toBe(200);
      const html = await res.text();

      expect(html, pagina.caminho).toContain(pagina.titulo);
      expect(html, pagina.caminho).toContain('Começar');
      expect(html, pagina.caminho).toContain('API');
      expect(html, pagina.caminho).toContain('Embed');
      expect(html, pagina.caminho).toContain('Exemplos');
      expect(html, pagina.caminho).toContain('>v1<');
      expect(html, pagina.caminho).toContain('Console');
      expect(html, pagina.caminho).toContain('Criar chave');
      expect(html, pagina.caminho).toContain('Buscar na documentação');

      // Regra de seguranca: nunca exemplificar Bearer pk_ na API /v1/*
      expect(html, pagina.caminho).not.toMatch(/Bearer\s+pk_/);
    }
  });

  it('serve as páginas via subdomínio docs.localhost com status 200', async () => {
    for (const pagina of [PAGINAS[0], PAGINAS[2], PAGINAS[4], PAGINAS[6]]) {
      const res = await requisitar(pagina.subdomPath, {
        host: `docs.localhost:${porta}`,
      });
      expect(res.status, `docs.localhost${pagina.subdomPath}`).toBe(200);
      const html = await res.text();
      expect(html, `docs.localhost${pagina.subdomPath}`).toContain(pagina.titulo);
    }
  });

  it('Doc-Auth e Doc-API documentam os 5 endpoints, máquina de estados e separação sk_* vs pk_*', async () => {
    const resAuth = await requisitar('/docs/autenticacao');
    expect(resAuth.status).toBe(200);
    const htmlAuth = await resAuth.text();
    expect(htmlAuth).toContain('sk_live_');
    expect(htmlAuth).toContain('sk_test_');
    expect(htmlAuth).toContain('pk_live_');
    expect(htmlAuth).toContain('pk_test_');
    expect(htmlAuth).toContain('Authorization: Bearer');

    const resApi = await requisitar('/docs/api');
    expect(resApi.status).toBe(200);
    const htmlApi = await resApi.text();
    expect(htmlApi).toContain('https://api.provotica.com.br/v1');
    expect(htmlApi).toContain('/frames');
    expect(htmlApi).toContain('/jobs/{id}');
    expect(htmlApi).toContain('/frames/{sku}/model');
    expect(htmlApi).toContain('DELETE');
    expect(htmlApi).toContain('queued');
    expect(htmlApi).toContain('processing');
    expect(htmlApi).toContain('review');
    expect(htmlApi).toContain('done');
    expect(htmlApi).toContain('failed');
  });

  it('Doc-Webhooks, Doc-Limites e Doc-Embed documentam contratos de assinatura, erros e eventos', async () => {
    const htmlWebhooks = await (await requisitar('/docs/webhooks')).text();
    expect(htmlWebhooks).toContain('job.done');
    expect(htmlWebhooks).toContain('job.failed');
    expect(htmlWebhooks).toContain('Provotica-Signature');
    expect(htmlWebhooks).toContain('whsec_');

    const htmlLimites = await (await requisitar('/docs/limites')).text();
    for (const codigo of ['400', '401', '402', '404', '422', '429', 'Retry-After']) {
      expect(htmlLimites).toContain(codigo);
    }

    const htmlEmbed = await (await requisitar('/docs/embed')).text();
    expect(htmlEmbed).toContain('https://embed.provotica.com.br/v1.js');
    expect(htmlEmbed).toContain('pk_live_');
    expect(htmlEmbed).toContain('data-key');
    expect(htmlEmbed).toContain('data-sku');
    expect(htmlEmbed).toContain('data-lang');
    expect(htmlEmbed).toContain('data-target');
    expect(htmlEmbed).toContain('provotica:tried');
    expect(htmlEmbed).toContain('provotica:buy');
  });

  it('Doc-Fotos exibe os 3 ângulos obrigatórios e serve o PDF da folha de captura em /docs/folha-de-captura.pdf', async () => {
    const resFotos = await requisitar('/docs/fotos');
    expect(resFotos.status).toBe(200);
    const htmlFotos = await resFotos.text();
    expect(htmlFotos).toContain('Frente');
    expect(htmlFotos).toContain('Lateral');
    expect(htmlFotos).toContain('Três quartos');
    expect(htmlFotos).toContain('/docs/folha-de-captura.pdf');

    const resPdf = await requisitar('/docs/folha-de-captura.pdf');
    expect(resPdf.status).toBe(200);
    expect(resPdf.headers.get('content-type') || '').toContain('application/pdf');
    const bytes = new Uint8Array(await resPdf.arrayBuffer());
    expect(bytes.byteLength).toBeGreaterThan(100);
    expect(Buffer.from(bytes.subarray(0, 5)).toString('ascii')).toBe('%PDF-');
  });

  it('Doc-Integracoes e Doc-SDKs documentam plataformas e exemplos em Node, PHP e curl', async () => {
    const htmlIntegracoes = await (await requisitar('/docs/integracoes')).text();
    for (const plat of ['Shopify', 'VTEX', 'Nuvemshop', 'WooCommerce', 'Tray']) {
      expect(htmlIntegracoes).toContain(plat);
    }

    const htmlSdks = await (await requisitar('/docs/sdks')).text();
    expect(htmlSdks).toContain('Node');
    expect(htmlSdks).toContain('PHP');
    expect(htmlSdks).toContain('curl');
    expect(htmlSdks).toContain('@provotica/sdk');
  });
});
