import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getSqlOwner, closeAll } from '@provotica/db';
import { liberarLojaParaTeste } from './helpers/assinatura';

const PORT = Number(process.env.TEST_SERVER_PORT || process.env.TEST_PORT || 3260);
const BASE_URL = `http://127.0.0.1:${PORT}`;

const createdLojaIds: string[] = [];
const createdSlugs: string[] = [];
const createdUserIds: string[] = [];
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

describe('Fase 6: final.vazamento.http.test.ts - Auditoria Final de Vazamento de Dados e Isolamento Multitenant (Lupa7)', () => {
  const sufixo = gerarSufixo();

  // Dados Loja A (preço oculto)
  const slugA = `otica-a-vaz-${sufixo}`;
  const emailA = `dono-a-vaz-${sufixo}@example.com`;
  const nomeLojaA = `Ótica Alpha Vazamento ${sufixo}`;
  const whatsappA = '11988881111';
  let idLojaA = '';
  let idUserA = '';
  let cookiesLojaA = '';
  let idProdA1 = '';
  let idProdA2 = '';
  const nomeProdA1 = `Armação Alpha A1 ${sufixo}`;
  const nomeProdA2 = `Solar Beta A2 ${sufixo}`;
  const precoCentavosA1 = 35000; // R$ 350,00
  const precoCentavosA2 = 45000; // R$ 450,00

  // Dados Loja B (preço visível)
  const slugB = `otica-b-vaz-${sufixo}`;
  const emailB = `dono-b-vaz-${sufixo}@example.com`;
  const nomeLojaB = `Ótica Beta Segura ${sufixo}`;
  const whatsappB = '11977772222';
  let idLojaB = '';
  let idUserB = '';
  let cookiesLojaB = '';
  let idProdB1 = '';
  let idProdB2 = '';
  const nomeProdB1 = `Armação Gamma B1 ${sufixo}`;
  const nomeProdB2 = `Solar Delta B2 ${sufixo}`;
  const precoCentavosB1 = 59000; // R$ 590,00
  const precoCentavosB2 = 79000; // R$ 790,00

  beforeAll(async () => {
    createdSlugs.push(slugA, slugB);
    createdEmails.push(emailA, emailB);

    const sqlOwner = getSqlOwner();

    // 1. Cadastra Loja A via API
    const resCadA = await requisitar('/api/cadastro', {
      method: 'POST',
      body: {
        nome: 'Dono Loja Alpha',
        nomeLoja: nomeLojaA,
        email: emailA,
        senha: 'SenhaSegura123!',
        whatsapp: whatsappA,
        slug: slugA,
        plano: 'essencial',
      },
    });
    expect([200, 201]).toContain(resCadA.status);
    cookiesLojaA = extrairCookies(resCadA);
    expect(cookiesLojaA).toBeTruthy();

    const [uA] = await sqlOwner`SELECT id FROM neon_auth."user" WHERE email = ${emailA}`;
    idUserA = uA.id;
    createdUserIds.push(idUserA);
    const [lA] = await sqlOwner`SELECT id FROM lojas WHERE dono_user_id = ${idUserA}`;
    idLojaA = lA.id;
    createdLojaIds.push(idLojaA);
    await liberarLojaParaTeste(sqlOwner, idLojaA);

    // Configura Loja A com preco oculto (mostrarPreco: false)
    await sqlOwner`
      UPDATE configuracoes_loja
      SET mostrar_preco = false, mostrar_desconto = false
      WHERE loja_id = ${idLojaA}::uuid
    `;

    // Cadastra 2 produtos na Loja A
    const [pA1] = await sqlOwner`
      INSERT INTO produtos (loja_id, nome, marca, descricao, preco_centavos, tipo, publico)
      VALUES (${idLojaA}::uuid, ${nomeProdA1}, 'AlphaMarca', 'Descricao Produto A1', ${precoCentavosA1}, 'solar', 'unissex')
      RETURNING id
    `;
    idProdA1 = pA1.id;
    createdProductIds.push(idProdA1);

    const [pA2] = await sqlOwner`
      INSERT INTO produtos (loja_id, nome, marca, descricao, preco_centavos, tipo, publico)
      VALUES (${idLojaA}::uuid, ${nomeProdA2}, 'AlphaMarca', 'Descricao Produto A2', ${precoCentavosA2}, 'armacao_grau', 'feminino')
      RETURNING id
    `;
    idProdA2 = pA2.id;
    createdProductIds.push(idProdA2);

    // 2. Cadastra Loja B via API
    const resCadB = await requisitar('/api/cadastro', {
      method: 'POST',
      body: {
        nome: 'Dono Loja Beta',
        nomeLoja: nomeLojaB,
        email: emailB,
        senha: 'SenhaSegura123!',
        whatsapp: whatsappB,
        slug: slugB,
        plano: 'profissional',
      },
    });
    expect([200, 201]).toContain(resCadB.status);
    cookiesLojaB = extrairCookies(resCadB);
    expect(cookiesLojaB).toBeTruthy();

    const [uB] = await sqlOwner`SELECT id FROM neon_auth."user" WHERE email = ${emailB}`;
    idUserB = uB.id;
    createdUserIds.push(idUserB);
    const [lB] = await sqlOwner`SELECT id FROM lojas WHERE dono_user_id = ${idUserB}`;
    idLojaB = lB.id;
    createdLojaIds.push(idLojaB);
    await liberarLojaParaTeste(sqlOwner, idLojaB);

    // Cadastra 2 produtos na Loja B
    const [pB1] = await sqlOwner`
      INSERT INTO produtos (loja_id, nome, marca, descricao, preco_centavos, tipo, publico)
      VALUES (${idLojaB}::uuid, ${nomeProdB1}, 'BetaMarca', 'Descricao Produto B1', ${precoCentavosB1}, 'solar', 'masculino')
      RETURNING id
    `;
    idProdB1 = pB1.id;
    createdProductIds.push(idProdB1);

    const [pB2] = await sqlOwner`
      INSERT INTO produtos (loja_id, nome, marca, descricao, preco_centavos, tipo, publico)
      VALUES (${idLojaB}::uuid, ${nomeProdB2}, 'BetaMarca', 'Descricao Produto B2', ${precoCentavosB2}, 'armacao_grau', 'unissex')
      RETURNING id
    `;
    idProdB2 = pB2.id;
    createdProductIds.push(idProdB2);
  }, 90000);

  afterAll(async () => {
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
      console.error('Erro no teardown final.vazamento.http.test.ts:', err);
    } finally {
      await closeAll();
    }
  }, 30000);

  // Lista de dados sensíveis de B que NUNCA podem vazar para A
  function verificarAusenciaDadosB(textoOuJson: string, contexto: string) {
    expect(textoOuJson, `[${contexto}] Não deve conter email do dono da Loja B`).not.toContain(emailB);
    expect(textoOuJson, `[${contexto}] Não deve conter id da Loja B`).not.toContain(idLojaB);
    expect(textoOuJson, `[${contexto}] Não deve conter id do usuário dono de B`).not.toContain(idUserB);
    expect(textoOuJson, `[${contexto}] Não deve conter slug da Loja B`).not.toContain(slugB);
    expect(textoOuJson, `[${contexto}] Não deve conter whatsapp da Loja B`).not.toContain(whatsappB);
    expect(textoOuJson, `[${contexto}] Não deve conter nome do produto 1 da Loja B`).not.toContain(nomeProdB1);
    expect(textoOuJson, `[${contexto}] Não deve conter nome do produto 2 da Loja B`).not.toContain(nomeProdB2);
    expect(textoOuJson, `[${contexto}] Não deve conter nome da Loja B`).not.toContain(nomeLojaB);
    expect(textoOuJson, `[${contexto}] Não deve conter preço do produto 1 de B (59000)`).not.toContain(String(precoCentavosB1));
    expect(textoOuJson, `[${contexto}] Não deve conter preço formatado de B (590,00)`).not.toContain('590,00');
    expect(textoOuJson, `[${contexto}] Não deve conter preço do produto 2 de B (79000)`).not.toContain(String(precoCentavosB2));
    expect(textoOuJson, `[${contexto}] Não deve conter preço formatado de B (790,00)`).not.toContain('790,00');
  }

  // Lista de chaves restritas que nunca podem estar em respostas públicas
  const CHAVES_RESTRITAS_PUBLICAS = [
    'loja_id',
    'lojaId',
    'dono_user_id',
    'donoUserId',
    'email',
    'senha',
    'gateway',
    'assinatura',
  ];

  function verificarChavesRestritasPublicas(textoOuJson: string, contexto: string) {
    for (const chave of CHAVES_RESTRITAS_PUBLICAS) {
      // Verifica se a chave aparece como propriedade JSON: "chave": ou \"chave\":
      const padraoJson = new RegExp(`["\\\\]*${chave}["\\\\]*\\s*:`, 'i');
      expect(
        padraoJson.test(textoOuJson),
        `[${contexto}] Resposta pública não deve expor a chave restrita "${chave}"`
      ).toBe(false);
    }
  }

  describe('1. Respostas Públicas da Loja A: sem e-mail do dono, sem chaves restritas, sem dados de B e preço oculto protegido', () => {
    it('Home do catálogo público (GET /) com Host de A', async () => {
      const res = await requisitar('/', { host: `${slugA}.localhost:${PORT}` });
      expect(res.status).toBe(200);
      const html = await res.text();

      // Não contém email do dono de A
      expect(html, 'Home pública de A não deve conter o email do dono de A').not.toContain(emailA);

      // Não contém nenhum dado de B
      verificarAusenciaDadosB(html, 'Catálogo Home A');

      // Preço oculto de A: não deve exibir nem o valor nem os centavos (35000, 350,00, 45000, 450,00)
      expect(html, 'Catálogo com preço oculto não deve vazar centavos do produto A1').not.toContain('35000');
      expect(html, 'Catálogo com preço oculto não deve vazar valor formatado de A1').not.toContain('350,00');
      expect(html, 'Catálogo com preço oculto não deve vazar centavos do produto A2').not.toContain('45000');
      expect(html, 'Catálogo com preço oculto não deve vazar valor formatado de A2').not.toContain('450,00');
      expect(html, 'Deve conter texto "Consulte" quando preço estiver oculto').toContain('Consulte');

      // Não contém chaves internas
      verificarChavesRestritasPublicas(html, 'Catálogo Home A');
    });

    it('Página pública do produto (GET /p/<idProdA1>) com Host de A', async () => {
      const res = await requisitar(`/p/${idProdA1}`, { host: `${slugA}.localhost:${PORT}` });
      expect(res.status).toBe(200);
      const html = await res.text();

      expect(html, 'Página do produto de A não deve conter o email do dono de A').not.toContain(emailA);
      verificarAusenciaDadosB(html, 'Produto A1');

      // Preço oculto no produto
      expect(html, 'Página do produto com preço oculto não deve vazar 35000').not.toContain('35000');
      expect(html, 'Página do produto com preço oculto não deve vazar 350,00').not.toContain('350,00');
      expect(html).toContain('Consulte');

      verificarChavesRestritasPublicas(html, 'Produto A1');
    });

    it('Rota /api/catalogo se existir: confere ausência de dados de B e de chaves restritas', async () => {
      const res = await requisitar('/api/catalogo', { host: `${slugA}.localhost:${PORT}` });
      // Se a rota existir (200), confere payload; se não existir (404), é esperado
      if (res.status === 200) {
        const corpo = await res.text();
        expect(corpo).not.toContain(emailA);
        verificarAusenciaDadosB(corpo, '/api/catalogo');
        verificarChavesRestritasPublicas(corpo, '/api/catalogo');
      } else {
        expect(res.status).toBe(404);
      }
    });

    it('Rota /api/eventos: POST público com Host de A', async () => {
      // POST com payload válido de produto da própria loja A
      const res = await requisitar('/api/eventos', {
        method: 'POST',
        host: `${slugA}.localhost:${PORT}`,
        body: {
          tipo: 'produto_visto',
          produtoId: idProdA1,
        },
      });
      expect(res.status).toBe(204);
      const texto = await res.text();
      expect(texto).toBe('');
      verificarAusenciaDadosB(texto, '/api/eventos');
    });

    it('Páginas legais públicas (/termos, /privacidade, /reembolso)', async () => {
      const rotasLegais = ['/termos', '/privacidade', '/reembolso'];
      for (const rota of rotasLegais) {
        const res = await requisitar(rota, { host: `localhost:${PORT}` });
        expect(res.status).toBe(200);
        const html = await res.text();

        expect(html, `${rota} não deve conter email de A`).not.toContain(emailA);
        verificarAusenciaDadosB(html, rota);
        verificarChavesRestritasPublicas(html, rota);
      }
    });
  });

  describe('2. Respostas Autenticadas do Painel de A: isolamento estrito contra Loja B', () => {
    it('GET /api/produtos com sessão de A', async () => {
      const res = await requisitar('/api/produtos', {
        method: 'GET',
        cookies: cookiesLojaA,
      });
      expect(res.status).toBe(200);
      const dados = await res.json();
      const str = JSON.stringify(dados);

      // Deve listar os produtos de A
      expect(str).toContain(nomeProdA1);
      expect(str).toContain(nomeProdA2);

      // Não pode conter nenhum dado de B
      verificarAusenciaDadosB(str, 'GET /api/produtos (sessão A)');
    });

    it('GET /api/configuracoes com sessão de A', async () => {
      const res = await requisitar('/api/configuracoes', {
        method: 'GET',
        cookies: cookiesLojaA,
      });
      expect(res.status).toBe(200);
      const dados = await res.json();
      const str = JSON.stringify(dados);

      verificarAusenciaDadosB(str, 'GET /api/configuracoes (sessão A)');
    });

    it('GET /api/billing/estado com sessão de A', async () => {
      const res = await requisitar('/api/billing/estado', {
        method: 'GET',
        cookies: cookiesLojaA,
      });
      expect(res.status).toBe(200);
      const dados = await res.json();
      const str = JSON.stringify(dados);

      verificarAusenciaDadosB(str, 'GET /api/billing/estado (sessão A)');
    });

    it('GET /api/billing/extrato (ou equivalente em /api/billing/estado) com sessão de A', async () => {
      const resExtrato = await requisitar('/api/billing/extrato', {
        method: 'GET',
        cookies: cookiesLojaA,
      });
      if (resExtrato.status === 200) {
        const dados = await resExtrato.json();
        const str = JSON.stringify(dados);
        verificarAusenciaDadosB(str, 'GET /api/billing/extrato (sessão A)');
      } else {
        // Se a rota direta de extrato for via /api/billing/estado, estado já validado acima
        expect([200, 404, 405]).toContain(resExtrato.status);
      }
    });

    it('GET /api/indicadores com sessão de A', async () => {
      const res = await requisitar('/api/indicadores?dias=30', {
        method: 'GET',
        cookies: cookiesLojaA,
      });
      expect(res.status).toBe(200);
      const dados = await res.json();
      const str = JSON.stringify(dados);

      // Não pode conter nomes nem produtos de B
      verificarAusenciaDadosB(str, 'GET /api/indicadores (sessão A)');
    });

    it('GET /api/endereco (ou rotas de endereço) com sessão de A', async () => {
      const res = await requisitar('/api/endereco', {
        method: 'GET',
        cookies: cookiesLojaA,
      });
      // /api/endereco suporta POST para troca de endereço; GET retorna 405 se não suportado
      if (res.status === 200) {
        const dados = await res.json();
        const str = JSON.stringify(dados);
        verificarAusenciaDadosB(str, 'GET /api/endereco (sessão A)');
      } else {
        expect([404, 405]).toContain(res.status);
      }
    });

    it('HTML das telas do painel de A não contém email nem nome da Loja B', async () => {
      const telasPainel = [
        '/painel',
        '/painel/indicadores',
        '/painel/configuracoes',
        '/painel/plano-e-cobranca',
        '/painel/endereco',
      ];

      for (const tela of telasPainel) {
        const res = await requisitar(tela, {
          method: 'GET',
          host: `app.localhost:${PORT}`,
          cookies: cookiesLojaA,
        });
        expect(res.status).toBe(200);
        const html = await res.text();

        expect(html, `[Painel: ${tela}] Não deve conter email do dono de B`).not.toContain(emailB);
        expect(html, `[Painel: ${tela}] Não deve conter nome da Loja B`).not.toContain(nomeLojaB);
        expect(html, `[Painel: ${tela}] Não deve conter slug da Loja B`).not.toContain(slugB);
        expect(html, `[Painel: ${tela}] Não deve conter id da Loja B`).not.toContain(idLojaB);
      }
    });
  });

  describe('3. Proteções Adversariais de Acesso Cruzado entre Lojas', () => {
    it('Lojista A autenticado pedindo /api/produtos/<id de produto de B> recebe 404', async () => {
      const res = await requisitar(`/api/produtos/${idProdB1}`, {
        method: 'GET',
        cookies: cookiesLojaA,
      });
      expect(res.status, 'Tentativa de A acessar produto de B via API deve responder 404').toBe(404);
      const json = await res.json().catch(() => ({}));
      expect(json.erro).toContain('Produto não encontrado');
    });

    it('POST /api/eventos com host de A e produtoId de B não gera evento em B nem em A', async () => {
      const sqlOwner = getSqlOwner();

      // Consulta contagem prévia de eventos para o produto de B
      const [contagemPreviaB] = await sqlOwner`
        SELECT COALESCE(SUM(quantidade), 0)::int AS total
        FROM eventos_dia
        WHERE produto_id = ${idProdB1}::uuid
      `;
      const totalAntesB = Number(contagemPreviaB?.total ?? 0);

      const [contagemPreviaA] = await sqlOwner`
        SELECT COALESCE(SUM(quantidade), 0)::int AS total
        FROM eventos_dia
        WHERE loja_id = ${idLojaA}::uuid
      `;
      const totalAntesA = Number(contagemPreviaA?.total ?? 0);

      // Dispara evento fraudulento com host de A e produtoId de B
      const res = await requisitar('/api/eventos', {
        method: 'POST',
        host: `${slugA}.localhost:${PORT}`,
        body: {
          tipo: 'produto_visto',
          produtoId: idProdB1,
        },
      });

      // Resposta pública é sempre 204 para não vazar se o produto existe ou pertence a outra loja
      expect(res.status).toBe(204);

      // Confere no banco: NENHUM evento foi computado para o produto de B
      const [contagemPosB] = await sqlOwner`
        SELECT COALESCE(SUM(quantidade), 0)::int AS total
        FROM eventos_dia
        WHERE produto_id = ${idProdB1}::uuid
      `;
      const totalDepoisB = Number(contagemPosB?.total ?? 0);
      expect(totalDepoisB, 'Produto de B não deve receber eventos disparados com host de A').toBe(totalAntesB);

      // Confere no banco: NENHUM evento com produtoId de B foi gravado para a Loja A
      const [eventosLojaAComProdB] = await sqlOwner`
        SELECT COUNT(*)::int AS total
        FROM eventos_dia
        WHERE loja_id = ${idLojaA}::uuid AND produto_id = ${idProdB1}::uuid
      `;
      expect(Number(eventosLojaAComProdB.total), 'Loja A não deve registrar evento com produto de outra loja').toBe(0);
    });

    it('/api/indicadores com sessão de A nunca traz nome de produto de B', async () => {
      const res = await requisitar('/api/indicadores?dias=30', {
        method: 'GET',
        cookies: cookiesLojaA,
      });
      expect(res.status).toBe(200);
      const data = await res.json();

      const nomesRanking = (data.ranking || []).map((r: any) => r.nome);
      const nomesSemVisita = (data.semVisita || []).map((s: any) => s.nome);

      expect(nomesRanking).not.toContain(nomeProdB1);
      expect(nomesRanking).not.toContain(nomeProdB2);
      expect(nomesSemVisita).not.toContain(nomeProdB1);
      expect(nomesSemVisita).not.toContain(nomeProdB2);
    });
  });
});
