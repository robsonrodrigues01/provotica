import { describe, it, expect, afterAll } from 'vitest';
import { getSqlApp, getSqlOwner, closeAll } from '@provotica/db';

const PORT = Number(process.env.TEST_SERVER_PORT || process.env.TEST_PORT || 3100);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const createdLeadIds: string[] = [];

afterAll(async () => {
  if (createdLeadIds.length > 0 && process.env.DATABASE_URL) {
    try {
      const sql = getSqlOwner();
      await sql`DELETE FROM leads_empresas WHERE id IN ${sql(createdLeadIds)}`;
    } catch {
      // ignora em ambiente sem banco
    } finally {
      await closeAll();
    }
  }
});

async function requisitar(
  caminho: string,
  opcoes: {
    method?: string;
    host?: string;
    body?: unknown;
    headers?: Record<string, string>;
  } = {},
): Promise<Response> {
  const host = opcoes.host || `empresas.localhost:${PORT}`;
  const headers: Record<string, string> = {
    Host: host,
    'x-forwarded-host': host,
    Origin: `http://${host}`,
    ...(opcoes.headers || {}),
  };

  let body: BodyInit | undefined;
  if (opcoes.body !== undefined) {
    if (typeof opcoes.body === 'string') {
      body = opcoes.body;
    } else {
      headers['content-type'] = headers['content-type'] || 'application/json';
      body = JSON.stringify(opcoes.body);
    }
  }

  return fetch(`${BASE_URL}${caminho}`, {
    method: opcoes.method || 'GET',
    headers,
    body,
    redirect: 'manual',
  });
}

const PAGINAS_EMPRESAS = [
  { subdominioPath: '/', prefixoPath: '/empresas', marcador: '3D e prova virtual no site da sua rede.' },
  { subdominioPath: '/api', prefixoPath: '/empresas/api', marcador: 'Fotos da armação entram, GLB sai.' },
  { subdominioPath: '/embed', prefixoPath: '/empresas/embed', marcador: 'O provador dentro do seu site.' },
  { subdominioPath: '/precos', prefixoPath: '/empresas/precos', marcador: 'Pague pelo que usar' },
  { subdominioPath: '/casos', prefixoPath: '/empresas/casos', marcador: 'Onde a prova virtual faz diferença' },
  { subdominioPath: '/seguranca', prefixoPath: '/empresas/seguranca', marcador: 'O rosto do cliente fica no aparelho dele.' },
  { subdominioPath: '/status', prefixoPath: '/empresas/status', marcador: 'Status do serviço' },
  { subdominioPath: '/vendas', prefixoPath: '/empresas/vendas', marcador: 'Vamos montar a proposta da sua rede' },
];

describe('Site Empresas B2B — 8 páginas', () => {
  it('renderiza as 8 páginas com status 200 via subdomínio empresas.* e via prefixo /empresas/*', async () => {
    for (const pagina of PAGINAS_EMPRESAS) {
      const resSub = await requisitar(pagina.subdominioPath, {
        host: `empresas.localhost:${PORT}`,
      });
      expect(resSub.status, `empresas.* ${pagina.subdominioPath}`).toBe(200);
      const htmlSub = await resSub.text();
      expect(htmlSub, `marcador em ${pagina.subdominioPath}`).toContain(pagina.marcador);

      // Navegação superior comum
      expect(htmlSub).toContain('API de 3D');
      expect(htmlSub).toContain('Embed do provador');
      expect(htmlSub).toContain('Preços');
      expect(htmlSub).toContain('Casos');
      expect(htmlSub).toContain('Segurança');
      expect(htmlSub).toContain('Docs');
      expect(htmlSub).toContain('Console');
      expect(htmlSub).toContain('Falar com vendas');

      // Rodapé em 3 colunas
      expect(htmlSub).toContain('Produto');
      expect(htmlSub).toContain('Desenvolvedores');
      expect(htmlSub).toContain('Empresa');
      expect(htmlSub).toContain('Para óticas');

      // Acesso direto por /empresas/* (preview/dev)
      const resPrefixo = await requisitar(pagina.prefixoPath, {
        host: `localhost:${PORT}`,
      });
      expect(resPrefixo.status, `localhost ${pagina.prefixoPath}`).toBe(200);
      expect(await resPrefixo.text()).toContain(pagina.marcador);
    }
  });

  it('links para a documentação funcionam no subdomínio empresas.*', async () => {
    expect((await requisitar('/docs')).status).toBe(200);
    expect((await requisitar('/docs/api')).status).toBe(200);
  });

  it('Emp-API usa Authorization: Bearer sk_live_... e não pk_live_', async () => {
    const res = await requisitar('/api');
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('Authorization: Bearer');
    expect(html).toContain('sk_live_');
    expect(html).not.toContain('pk_live_');
  });

  it('Emp-Embed exibe o snippet oficial embed.provotica.com.br/v1.js', async () => {
    const res = await requisitar('/embed');
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('https://embed.provotica.com.br/v1.js');
    expect(html).toContain('data-key=');
    expect(html).toContain('data-sku=');
  });

  it('Emp-Status exibe os 5 componentes monitorados', async () => {
    const res = await requisitar('/status');
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('API de geração de 3D');
    expect(html).toContain('Fila de produção de 3D');
    expect(html).toContain('Embed do provador (CDN)');
    expect(html).toContain('Webhooks');
    expect(html).toContain('Console');
  });

  it('Emp-Vendas exibe formulário com todos os campos de qualificação B2B', async () => {
    const res = await requisitar('/vendas');
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('name="nome"');
    expect(html).toContain('name="email"');
    expect(html).toContain('name="empresa"');
    expect(html).toContain('name="cargo"');
    expect(html).toContain('name="volumeSkus"');
    expect(html).toContain('name="numeroLojas"');
    expect(html).toContain('name="plataforma"');
    expect(html).toContain('name="objetivo"');
    expect(html).toContain('name="consentimento"');
  });

  it('GET /api/empresas/status retorna health check estruturado dos 5 componentes', async () => {
    const res = await requisitar('/api/empresas/status', {
      host: `empresas.localhost:${PORT}`,
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      geral: { status: string; titulo: string };
      verificadoEm: string;
      componentes: Array<{
        id: string;
        nome: string;
        status: string;
        rotulo: string;
        latenciaMs: number;
      }>;
    };

    expect(['operacional', 'indisponivel', 'em_breve']).toContain(json.geral.status);
    expect(typeof json.geral.titulo).toBe('string');
    expect(Number.isNaN(Date.parse(json.verificadoEm))).toBe(false);
    expect(json.componentes).toHaveLength(5);

    const nomes = json.componentes.map((c) => c.nome);
    expect(nomes).toEqual([
      'API de geração de 3D',
      'Fila de produção de 3D',
      'Embed do provador (CDN)',
      'Webhooks',
      'Console',
    ]);

    // O que ainda nao foi lancado nunca aparece como operacional.
    expect(json.componentes.map((c) => c.status)).toEqual([
      'operacional',
      'operacional',
      'em_breve',
      'operacional',
      'em_breve',
    ]);

    for (const comp of json.componentes) {
      expect(['operacional', 'indisponivel', 'em_breve']).toContain(comp.status);
      expect(typeof comp.rotulo).toBe('string');
      expect(typeof comp.latenciaMs).toBe('number');
      expect(comp.latenciaMs).toBeGreaterThanOrEqual(0);
    }
  });

  it('POST /api/empresas/vendas rejeita payloads inválidos (400/413/415)', async () => {
    const base = {
      nome: 'Maria Souza',
      email: 'maria@suarede.com.br',
      empresa: 'Rede Exemplo de Óticas',
      cargo: 'Gerente de e-commerce',
      volumeSkus: 'Até 500 armações',
      numeroLojas: 'Até 20 lojas',
      plataforma: 'Shopify',
      objetivo: 'Colocar prova virtual nas páginas de produto.',
      consentimento: true,
    };

    const semConsentimento = await requisitar('/api/empresas/vendas', {
      method: 'POST',
      body: { ...base, consentimento: false },
    });
    expect(semConsentimento.status).toBe(400);

    const emailInvalido = await requisitar('/api/empresas/vendas', {
      method: 'POST',
      body: { ...base, email: 'email-invalido' },
    });
    expect(emailInvalido.status).toBe(400);

    const semEmpresa = await requisitar('/api/empresas/vendas', {
      method: 'POST',
      body: { ...base, empresa: '   ' },
    });
    expect(semEmpresa.status).toBe(400);

    const tipoInvalido = await requisitar('/api/empresas/vendas', {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: 'texto puro',
    });
    expect(tipoInvalido.status).toBe(415);

    const gigante = await requisitar('/api/empresas/vendas', {
      method: 'POST',
      body: { ...base, objetivo: 'a'.repeat(20_000) },
    });
    expect(gigante.status).toBe(413);
  });

  it.skipIf(!process.env.DATABASE_URL)(
    'POST /api/empresas/vendas persiste lead comercial real no Postgres e retorna 201',
    async () => {
      const sufixo = Date.now().toString(36);
      const payload = {
        nome: `Maria Teste ${sufixo}`,
        email: `maria.${sufixo}@redeexemplo.com.br`,
        empresa: `Rede Exemplo ${sufixo}`,
        cargo: 'Diretora de E-commerce',
        volumeSkus: 'Até 500 armações',
        numeroLojas: 'Até 20 lojas',
        plataforma: 'VTEX',
        objetivo: 'Integrar API 3D e embed nas páginas de produto.',
        consentimento: true,
      };

      const res = await requisitar('/api/empresas/vendas', {
        method: 'POST',
        body: payload,
      });
      expect(res.status).toBe(201);
      const json = (await res.json()) as { id: string; mensagem: string };
      expect(json.id).toBeTruthy();
      expect(json.mensagem).toContain('Recebemos');
      createdLeadIds.push(json.id);

      const sql = getSqlOwner();
      const [linha] = await sql`
        SELECT nome, email, empresa, cargo, volume_skus, numero_lojas, plataforma, objetivo, consentimento
        FROM leads_empresas
        WHERE id = ${json.id}::uuid
      `;
      expect(linha).toMatchObject({
        nome: payload.nome,
        email: payload.email,
        empresa: payload.empresa,
        cargo: payload.cargo,
        volume_skus: payload.volumeSkus,
        numero_lojas: payload.numeroLojas,
        plataforma: payload.plataforma,
        objetivo: payload.objetivo,
        consentimento: true,
      });

      // O papel do app grava, mas nao le os contatos.
      await expect(getSqlApp()`SELECT email FROM leads_empresas LIMIT 1`).rejects.toThrow(/permission denied/);
    },
  );
});
