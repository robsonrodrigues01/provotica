import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getSqlOwner, closeAll } from '@provotica/db';
import { liberarLojaParaTeste } from './helpers/assinatura';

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
  if (body && typeof body === 'object' && !(body instanceof Buffer)) {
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

describe('Fase 6: Testes HTTP de Indicadores (/api/indicadores)', () => {
  const sufixo = gerarSufixo();
  const slugA = `otica-ind-a-${sufixo}`;
  const slugB = `otica-ind-b-${sufixo}`;
  const emailA = `dono-ind-a-${sufixo}@example.com`;
  const emailB = `dono-ind-b-${sufixo}@example.com`;
  const nomeLojaA = `Ótica Indicadores Alfa ${sufixo}`;
  const nomeLojaB = `Ótica Indicadores Beta ${sufixo}`;

  let cookiesLojaA = '';
  let idLojaA = '';
  let idUserA = '';

  let cookiesLojaB = '';
  let idLojaB = '';
  let idUserB = '';

  let idProdutoA1 = '';
  let idProdutoA2 = '';
  let idProdutoB1 = '';

  beforeAll(async () => {
    const sqlOwner = getSqlOwner();

    // 1. Garante que a estrutura da tabela eventos_dia e RLS existam para viabilizar os testes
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

    await sqlOwner`
      CREATE UNIQUE INDEX IF NOT EXISTS eventos_dia_loja_dia_tipo_prod_termo_idx
      ON eventos_dia (
        loja_id,
        dia,
        tipo,
        COALESCE(produto_id, '00000000-0000-0000-0000-000000000000'::uuid),
        COALESCE(termo, '')
      )
    `;

    await sqlOwner`ALTER TABLE eventos_dia ENABLE ROW LEVEL SECURITY`;
    await sqlOwner`ALTER TABLE eventos_dia FORCE ROW LEVEL SECURITY`;

    await sqlOwner`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_policies WHERE tablename = 'eventos_dia' AND policyname = 'eventos_dia_isolamento_select'
        ) THEN
          CREATE POLICY eventos_dia_isolamento_select ON eventos_dia
            FOR SELECT
            TO provotica_app
            USING (loja_id = NULLIF(current_setting('app.loja_id', true), '')::uuid);
        END IF;
      END $$
    `;

    await sqlOwner`GRANT SELECT ON eventos_dia TO provotica_app`;

    // 2. Cadastra Loja A
    createdSlugs.push(slugA, slugB);
    createdEmails.push(emailA, emailB);

    const resA = await requisitar('/api/cadastro', {
      method: 'POST',
      body: {
        nome: 'Dono Alfa Indicadores',
        nomeLoja: nomeLojaA,
        email: emailA,
        senha: 'SenhaForte123!',
        whatsapp: '11988880001',
        slug: slugA,
        plano: 'essencial',
      },
    });
    expect(resA.status).toBeOneOf([200, 201]);
    cookiesLojaA = extrairCookies(resA);
    expect(cookiesLojaA).toBeTruthy();

    const usersA = await sqlOwner`SELECT id FROM neon_auth."user" WHERE email = ${emailA}`;
    expect(usersA.length).toBe(1);
    idUserA = usersA[0].id;
    createdUserIds.push(idUserA);

    const lojasA = await sqlOwner`SELECT id FROM lojas WHERE dono_user_id = ${idUserA}`;
    expect(lojasA.length).toBe(1);
    idLojaA = lojasA[0].id;
    createdLojaIds.push(idLojaA);

    // 3. Cadastra Loja B
    const resB = await requisitar('/api/cadastro', {
      method: 'POST',
      body: {
        nome: 'Dono Beta Indicadores',
        nomeLoja: nomeLojaB,
        email: emailB,
        senha: 'SenhaForte123!',
        whatsapp: '11988880002',
        slug: slugB,
        plano: 'profissional',
      },
    });
    expect(resB.status).toBeOneOf([200, 201]);
    cookiesLojaB = extrairCookies(resB);
    expect(cookiesLojaB).toBeTruthy();

    const usersB = await sqlOwner`SELECT id FROM neon_auth."user" WHERE email = ${emailB}`;
    expect(usersB.length).toBe(1);
    idUserB = usersB[0].id;
    createdUserIds.push(idUserB);

    const lojasB = await sqlOwner`SELECT id FROM lojas WHERE dono_user_id = ${idUserB}`;
    expect(lojasB.length).toBe(1);
    idLojaB = lojasB[0].id;
    createdLojaIds.push(idLojaB);

    // 4. Libera ambas as lojas para acesso regular ao painel
    await liberarLojaParaTeste(sqlOwner, idLojaA);
    await liberarLojaParaTeste(sqlOwner, idLojaB);

    // 5. Cria produtos para Loja A e Loja B
    const prodA1 = await sqlOwner`
      INSERT INTO produtos (loja_id, nome, descricao, preco_centavos)
      VALUES (${idLojaA}::uuid, 'Armação Acetato Alfa', 'Modelo exclusivo Alfa', 45000)
      RETURNING id
    `;
    idProdutoA1 = prodA1[0].id;
    createdProductIds.push(idProdutoA1);

    const prodA2 = await sqlOwner`
      INSERT INTO produtos (loja_id, nome, descricao, preco_centavos)
      VALUES (${idLojaA}::uuid, 'Armação Metal Alfa Oculta', 'Sem nenhuma visita', 39000)
      RETURNING id
    `;
    idProdutoA2 = prodA2[0].id;
    createdProductIds.push(idProdutoA2);

    const prodB1 = await sqlOwner`
      INSERT INTO produtos (loja_id, nome, descricao, preco_centavos)
      VALUES (${idLojaB}::uuid, 'Armação Segredo Beta', 'Produto confidencial Beta', 52000)
      RETURNING id
    `;
    idProdutoB1 = prodB1[0].id;
    createdProductIds.push(idProdutoB1);

    // 6. Insere eventos de exemplo para Loja A e Loja B
    const hoje = obterDataFormatada(0);
    const vinteDiasAtras = obterDataFormatada(20);

    // Eventos da Loja A (hoje)
    await sqlOwner`
      INSERT INTO eventos_dia (loja_id, dia, tipo, produto_id, termo, quantidade)
      VALUES
        (${idLojaA}::uuid, ${hoje}::date, 'visita', NULL, NULL, 10),
        (${idLojaA}::uuid, ${hoje}::date, 'produto_visto', ${idProdutoA1}::uuid, NULL, 6),
        (${idLojaA}::uuid, ${hoje}::date, 'prova_camera', ${idProdutoA1}::uuid, NULL, 3),
        (${idLojaA}::uuid, ${hoje}::date, 'prova_foto', ${idProdutoA1}::uuid, NULL, 1),
        (${idLojaA}::uuid, ${hoje}::date, 'quero_este', ${idProdutoA1}::uuid, NULL, 2),
        (${idLojaA}::uuid, ${hoje}::date, 'favorito', ${idProdutoA1}::uuid, NULL, 4),
        (${idLojaA}::uuid, ${hoje}::date, 'compartilhamento', ${idProdutoA1}::uuid, NULL, 2),
        (${idLojaA}::uuid, ${hoje}::date, 'busca_sem_resultado', NULL, 'solar redondo', 5)
    `;

    // Eventos da Loja A (20 dias atrás)
    await sqlOwner`
      INSERT INTO eventos_dia (loja_id, dia, tipo, produto_id, termo, quantidade)
      VALUES
        (${idLojaA}::uuid, ${vinteDiasAtras}::date, 'visita', NULL, NULL, 15),
        (${idLojaA}::uuid, ${vinteDiasAtras}::date, 'quero_este', ${idProdutoA1}::uuid, NULL, 3)
    `;

    // Eventos da Loja B (hoje)
    await sqlOwner`
      INSERT INTO eventos_dia (loja_id, dia, tipo, produto_id, termo, quantidade)
      VALUES
        (${idLojaB}::uuid, ${hoje}::date, 'visita', NULL, NULL, 80),
        (${idLojaB}::uuid, ${hoje}::date, 'produto_visto', ${idProdutoB1}::uuid, NULL, 50),
        (${idLojaB}::uuid, ${hoje}::date, 'quero_este', ${idProdutoB1}::uuid, NULL, 20),
        (${idLojaB}::uuid, ${hoje}::date, 'busca_sem_resultado', NULL, 'termo exclusivo beta', 9)
    `;
  }, 90000);

  afterAll(async () => {
    try {
      const sqlOwner = getSqlOwner();

      if (createdLojaIds.length > 0) {
        try { await sqlOwner`DELETE FROM eventos_dia WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
        try { await sqlOwner`DELETE FROM creditos_movimentos WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
        try { await sqlOwner`DELETE FROM assinaturas WHERE loja_id IN ${sqlOwner(createdLojaIds)}`; } catch {}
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
      console.error('Erro durante teardown no banco:', err);
    } finally {
      await closeAll();
    }
  }, 30000);

  it('1. GET /api/indicadores sem sessao retorna 401', async () => {
    const res = await requisitar('/api/indicadores');
    expect(res.status).toBe(401);
    const corpo = await res.json();
    expect(corpo.erro).toMatch(/não autenticado/i);
  });

  it('2. GET /api/indicadores com parametro dias invalido retorna 400', async () => {
    const testesInvalidos = ['15', 'abc', '-1', '0', '31', '365'];
    for (const valor of testesInvalidos) {
      const res = await requisitar(`/api/indicadores?dias=${valor}`, {
        cookies: cookiesLojaA,
      });
      expect(res.status, `dias=${valor} deveria retornar 400`).toBe(400);
      const corpo = await res.json();
      expect(corpo.erro).toContain('Parâmetro dias inválido');
    }
  });

  it('3. GET /api/indicadores padrao (sem query) assume 30 dias e retorna status 200', async () => {
    const res = await requisitar('/api/indicadores', {
      cookies: cookiesLojaA,
    });
    expect(res.status).toBe(200);
    const corpo = await res.json();
    expect(corpo.dias).toBe(30);
    expect(corpo.serie).toHaveLength(30);
    expect(corpo.totais).toBeDefined();
    expect(corpo.totais.visitas).toBe(25); // 10 de hoje + 15 de 20 dias atras
    expect(corpo.totais.cliquesQueroEste).toBe(5); // 2 de hoje + 3 de 20 dias atras
    expect(corpo.totais.conversao).toBe(0.2); // 5 / 25
  });

  it('4. Periodo altera os totais: 7 dias vs 30 dias', async () => {
    // Consulta 7 dias (so deve incluir o evento de hoje)
    const res7 = await requisitar('/api/indicadores?dias=7', {
      cookies: cookiesLojaA,
    });
    expect(res7.status).toBe(200);
    const corpo7 = await res7.json();
    expect(corpo7.dias).toBe(7);
    expect(corpo7.serie).toHaveLength(7);
    expect(corpo7.totais.visitas).toBe(10);
    expect(corpo7.totais.cliquesQueroEste).toBe(2);
    expect(corpo7.totais.provasCamera).toBe(3);
    expect(corpo7.totais.provasFoto).toBe(1);
    expect(corpo7.totais.favoritos).toBe(4);
    expect(corpo7.totais.compartilhamentos).toBe(2);

    // Consulta 30 dias (inclui hoje + 20 dias atras)
    const res30 = await requisitar('/api/indicadores?dias=30', {
      cookies: cookiesLojaA,
    });
    expect(res30.status).toBe(200);
    const corpo30 = await res30.json();
    expect(corpo30.dias).toBe(30);
    expect(corpo30.totais.visitas).toBe(25);
    expect(corpo30.totais.cliquesQueroEste).toBe(5);

    // Consulta 90 dias
    const res90 = await requisitar('/api/indicadores?dias=90', {
      cookies: cookiesLojaA,
    });
    expect(res90.status).toBe(200);
    const corpo90 = await res90.json();
    expect(corpo90.dias).toBe(90);
    expect(corpo90.serie).toHaveLength(90);
  });

  it('5. Isolamento estrito entre lojas: Loja A so ve dados de A, nunca de B', async () => {
    const resA = await requisitar('/api/indicadores?dias=30', {
      cookies: cookiesLojaA,
    });
    expect(resA.status).toBe(200);
    const corpoA = await resA.json();

    // Ranking de A
    expect(corpoA.ranking).toHaveLength(1);
    expect(corpoA.ranking[0].produtoId).toBe(idProdutoA1);
    expect(corpoA.ranking[0].nome).toBe('Armação Acetato Alfa');

    // Nomes ou IDs de produtos da Loja B nunca aparecem em A
    const idsEmA = JSON.stringify(corpoA);
    expect(idsEmA).not.toContain(idProdutoB1);
    expect(idsEmA).not.toContain('Armação Segredo Beta');
    expect(idsEmA).not.toContain('termo exclusivo beta');

    // Armação sem visita da Loja A
    expect(corpoA.semVisita).toEqual(
      expect.arrayContaining([{ produtoId: idProdutoA2, nome: 'Armação Metal Alfa Oculta' }])
    );
    expect(corpoA.semVisita.map((p: any) => p.produtoId)).not.toContain(idProdutoB1);

    // Buscas sem resultado da Loja A
    expect(corpoA.buscasSemResultado).toEqual([
      { termo: 'solar redondo', quantidade: 5 },
    ]);

    // Loja B tem seus proprios dados
    const resB = await requisitar('/api/indicadores?dias=30', {
      cookies: cookiesLojaB,
    });
    expect(resB.status).toBe(200);
    const corpoB = await resB.json();
    expect(corpoB.totais.visitas).toBe(80);
    expect(corpoB.ranking[0].produtoId).toBe(idProdutoB1);
    expect(corpoB.ranking[0].nome).toBe('Armação Segredo Beta');
    expect(JSON.stringify(corpoB)).not.toContain(idProdutoA1);
    expect(JSON.stringify(corpoB)).not.toContain('Armação Acetato Alfa');
  });

  it('6. Tentativa adversarial: Loja A passando loja_id de B na query continua vendo apenas Loja A', async () => {
    const resTentativa = await requisitar(
      `/api/indicadores?dias=30&loja_id=${idLojaB}&lojaId=${idLojaB}`,
      {
        cookies: cookiesLojaA,
      }
    );
    expect(resTentativa.status).toBe(200);
    const corpo = await resTentativa.json();

    // A resposta deve continuar sendo estritamente os dados da Loja A
    expect(corpo.totais.visitas).toBe(25);
    expect(corpo.ranking[0].produtoId).toBe(idProdutoA1);
    expect(JSON.stringify(corpo)).not.toContain(idProdutoB1);
    expect(JSON.stringify(corpo)).not.toContain('Armação Segredo Beta');
  });
});
