/**
 * Teste do modulo de eventos e metricas anonimas (Fase 6): packages/db/test/eventos.test.ts
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { type Sql } from "postgres";
import { readFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import dns from "node:dns";

if (typeof dns.setDefaultResultOrder === "function") {
  dns.setDefaultResultOrder("ipv4first");
}

import {
  withLoja,
  getSqlApp,
  getSqlOwner,
  closeAll,
  reintentarConexao,
  registrarEvento,
  limparEventosAntigos,
  indicadoresDaLoja,
  TIPOS_EVENTO,
} from "../src/index";

const __dirname = dirname(fileURLToPath(import.meta.url));

async function carregarEnvLocal(): Promise<void> {
  const envPath = join(__dirname, "..", "..", "..", ".env.local");
  try {
    const content = await readFile(envPath, "utf-8");
    for (const linha of content.split("\n")) {
      const match = linha.match(/^([A-Z_][A-Z0-9_]*)="?([^"]*)"?$/);
      if (match) {
        const [, chave, valor] = match;
        if (!process.env[chave]) process.env[chave] = valor;
      }
    }
  } catch {
    // Variaveis ja estao no ambiente
  }
}

function sufixoAleatorio(): string {
  return Math.random().toString(36).slice(2, 10);
}

interface LojaFixture {
  id: string;
  slug: string;
  produto1Id: string;
  produto2Id: string;
}

let lojaA: LojaFixture;
let lojaB: LojaFixture;
let lojaC: { id: string; slug: string };
let sqlDono: Sql;

beforeAll(async () => {
  await carregarEnvLocal();

  sqlDono = getSqlOwner();

  await reintentarConexao(async () => {
    const slugA = `ev-a-${sufixoAleatorio()}`;
    const slugB = `ev-b-${sufixoAleatorio()}`;
    const slugC = `ev-c-${sufixoAleatorio()}`;

    // 1. Criar lojas
    const [lojaARow] = await sqlDono<Array<{ id: string }>>`
      INSERT INTO lojas (slug, nome, whatsapp)
      VALUES (${slugA}, 'Otica A Eventos', '11999990001')
      RETURNING id
    `;
    const [lojaBRow] = await sqlDono<Array<{ id: string }>>`
      INSERT INTO lojas (slug, nome, whatsapp)
      VALUES (${slugB}, 'Otica B Eventos', '11999990002')
      RETURNING id
    `;
    const [lojaCRow] = await sqlDono<Array<{ id: string }>>`
      INSERT INTO lojas (slug, nome, whatsapp)
      VALUES (${slugC}, 'Otica C Sem Visitas', '11999990003')
      RETURNING id
    `;

    // 2. Criar assinaturas ativas para calculo de saldo de creditos
    await sqlDono`
      INSERT INTO assinaturas (loja_id, plano_id, forma_pagamento, status)
      VALUES
        (${lojaARow.id}, 'essencial', 'cortesia', 'ativa'),
        (${lojaBRow.id}, 'essencial', 'cortesia', 'ativa'),
        (${lojaCRow.id}, 'essencial', 'cortesia', 'ativa')
      ON CONFLICT (loja_id) DO NOTHING
    `;

    // 3. Criar produtos para loja A e loja B
    const [prodA1] = await sqlDono<Array<{ id: string }>>`
      INSERT INTO produtos (loja_id, nome, preco_centavos)
      VALUES (${lojaARow.id}, 'Armacao Aviador A1', 25000)
      RETURNING id
    `;
    const [prodA2] = await sqlDono<Array<{ id: string }>>`
      INSERT INTO produtos (loja_id, nome, preco_centavos)
      VALUES (${lojaARow.id}, 'Armacao Redonda A2', 30000)
      RETURNING id
    `;
    const [prodB1] = await sqlDono<Array<{ id: string }>>`
      INSERT INTO produtos (loja_id, nome, preco_centavos)
      VALUES (${lojaBRow.id}, 'Oculos Sol B1', 45000)
      RETURNING id
    `;

    lojaA = {
      id: lojaARow.id,
      slug: slugA,
      produto1Id: prodA1.id,
      produto2Id: prodA2.id,
    };
    lojaB = {
      id: lojaBRow.id,
      slug: slugB,
      produto1Id: prodB1.id,
      produto2Id: "",
    };
    lojaC = {
      id: lojaCRow.id,
      slug: slugC,
    };
  });
}, 60000);

afterAll(async () => {
  if (sqlDono && lojaA && lojaB && lojaC) {
    await reintentarConexao(async () => {
      const ids = [lojaA.id, lojaB.id, lojaC.id];
      await sqlDono`DELETE FROM eventos_dia WHERE loja_id = ANY(${ids})`;
      await sqlDono`DELETE FROM creditos_movimentos WHERE loja_id = ANY(${ids})`;
      await sqlDono`DELETE FROM assinaturas WHERE loja_id = ANY(${ids})`;
      await sqlDono`DELETE FROM produtos WHERE loja_id = ANY(${ids})`;
      await sqlDono`DELETE FROM lojas WHERE id = ANY(${ids})`;
    });
  }
  await closeAll();
}, 60000);

describe("Metricas agregadas e eventos anonimos (@provotica/db)", () => {
  // 1. Soma incremental (3 chamadas = quantidade 3)
  it("1. soma incremental: 3 chamadas resultam em quantidade 3", async () => {
    await registrarEvento(lojaA.id, { tipo: "visita" });
    await registrarEvento(lojaA.id, { tipo: "visita" });
    await registrarEvento(lojaA.id, { tipo: "visita" });

    const rows = await withLoja(lojaA.id, (sql) =>
      sql<Array<{ quantidade: number }>>`
        SELECT quantidade
        FROM eventos_dia
        WHERE tipo = 'visita' AND produto_id IS NULL AND termo IS NULL
      `,
    );

    expect(rows.length).toBe(1);
    expect(Number(rows[0].quantidade)).toBe(3);
  });

  // 2. Produto de outra loja e ignorado
  it("2. produto de outra loja e ignorado sem erro", async () => {
    // Tenta registrar evento na loja A usando produto da loja B
    await registrarEvento(lojaA.id, {
      tipo: "produto_visto",
      produtoId: lojaB.produto1Id,
    });

    const rows = await withLoja(lojaA.id, (sql) =>
      sql`
        SELECT *
        FROM eventos_dia
        WHERE produto_id = ${lojaB.produto1Id}
      `,
    );

    // Nao deve ter gravado nenhum evento
    expect(rows.length).toBe(0);
  });

  // 3. Termo com '@' ou 6 digitos e rejeitado
  it("3. termo com '@' ou 6 digitos e rejeitado", async () => {
    // Rejeita email com arroba
    await expect(
      registrarEvento(lojaA.id, {
        tipo: "busca_sem_resultado",
        termo: "cliente@email.com",
      }),
    ).rejects.toThrow();

    // Rejeita 6 digitos consecutivos
    await expect(
      registrarEvento(lojaA.id, {
        tipo: "busca_sem_resultado",
        termo: "busca 123456",
      }),
    ).rejects.toThrow();

    // Rejeita sequencia de telefone / CPF (6 ou mais digitos)
    await expect(
      registrarEvento(lojaA.id, {
        tipo: "busca_sem_resultado",
        termo: "11999998888",
      }),
    ).rejects.toThrow();

    // Rejeita termo menor que 3 caracteres
    await expect(
      registrarEvento(lojaA.id, {
        tipo: "busca_sem_resultado",
        termo: "ab",
      }),
    ).rejects.toThrow();

    // Termo valido funciona normalmente e e convertido para minusculo
    await registrarEvento(lojaA.id, {
      tipo: "busca_sem_resultado",
      termo: "Armacao Redonda Dourada",
    });

    const rows = await withLoja(lojaA.id, (sql) =>
      sql<Array<{ termo: string; quantidade: number }>>`
        SELECT termo, quantidade
        FROM eventos_dia
        WHERE tipo = 'busca_sem_resultado'
      `,
    );

    expect(rows.length).toBe(1);
    expect(rows[0].termo).toBe("armacao redonda dourada");
    expect(Number(rows[0].quantidade)).toBe(1);
  });

  // 4. Tipo invalido rejeitado
  it("4. tipo invalido e rejeitado", async () => {
    await expect(
      registrarEvento(lojaA.id, {
        tipo: "tipo_inexistente" as any,
      }),
    ).rejects.toThrow();

    await expect(
      registrarEvento(lojaA.id, {
        tipo: "compra_concluida" as any,
      }),
    ).rejects.toThrow();
  });

  // 5. Tabela NAO tem coluna de ip, user_agent, sessao, imagem
  it("5. tabela eventos_dia nao possui colunas de identificacao pessoal ou imagem", async () => {
    const colunas = await sqlDono<Array<{ column_name: string }>>`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_name = 'eventos_dia'
    `;

    const nomesColunas = colunas.map((c) => c.column_name.toLowerCase());
    const proibidos = new Set(["ip", "user_agent", "sessao", "imagem", "session", "image"]);

    for (const nome of nomesColunas) {
      expect(proibidos.has(nome), `Coluna proibida encontrada: ${nome}`).toBe(false);
    }

    // Colunas esperadas
    expect(nomesColunas).toContain("loja_id");
    expect(nomesColunas).toContain("dia");
    expect(nomesColunas).toContain("tipo");
    expect(nomesColunas).toContain("produto_id");
    expect(nomesColunas).toContain("termo");
    expect(nomesColunas).toContain("quantidade");
  });

  // 6. RLS: provotica_app sem app.loja_id nao ve nada e com loja A nao ve eventos da loja B
  it("6. RLS: provotica_app sem loja_id nao ve nada e loja A nao ve loja B", async () => {
    // Insere evento na loja B
    await registrarEvento(lojaB.id, { tipo: "visita" });

    // Consulta direta com provotica_app sem set_config: deve retornar vazio
    const sqlApp = getSqlApp();
    const rowsSemSessao = await sqlApp`SELECT * FROM eventos_dia`;
    expect(rowsSemSessao.length).toBe(0);

    // Consulta como loja A: deve ver apenas registros de loja A
    const rowsLojaA = await withLoja(lojaA.id, (sql) =>
      sql<Array<{ loja_id: string }>>`SELECT loja_id FROM eventos_dia`,
    );
    expect(rowsLojaA.length).toBeGreaterThan(0);
    for (const r of rowsLojaA) {
      expect(r.loja_id).toBe(lojaA.id);
      expect(r.loja_id).not.toBe(lojaB.id);
    }
  });

  // 7. Escrita direta (INSERT/UPDATE/DELETE) como provotica_app e negada
  it("7. escrita direta (INSERT/UPDATE/DELETE) como provotica_app e negada pelas permissoes", async () => {
    await expect(
      withLoja(lojaA.id, (sql) =>
        sql`
          INSERT INTO eventos_dia (loja_id, dia, tipo, quantidade)
          VALUES (${lojaA.id}, CURRENT_DATE, 'visita', 1)
        `,
      ),
    ).rejects.toThrow();

    await expect(
      withLoja(lojaA.id, (sql) =>
        sql`
          UPDATE eventos_dia
          SET quantidade = 99
          WHERE loja_id = ${lojaA.id}
        `,
      ),
    ).rejects.toThrow();

    await expect(
      withLoja(lojaA.id, (sql) =>
        sql`
          DELETE FROM eventos_dia
          WHERE loja_id = ${lojaA.id}
        `,
      ),
    ).rejects.toThrow();
  });

  // 8. indicadoresDaLoja de A nao contem produto de B
  it("8. indicadoresDaLoja de A nao contem produtos da loja B", async () => {
    // Registra evento de produto visto no produto A1
    await registrarEvento(lojaA.id, {
      tipo: "produto_visto",
      produtoId: lojaA.produto1Id,
    });
    // Registra evento de produto visto no produto B1
    await registrarEvento(lojaB.id, {
      tipo: "produto_visto",
      produtoId: lojaB.produto1Id,
    });

    const indA = await indicadoresDaLoja(lojaA.id, 7);

    const rankingIds = indA.ranking.map((r) => r.produtoId);
    const semVisitaIds = indA.semVisita.map((s) => s.produtoId);

    expect(rankingIds).toContain(lojaA.produto1Id);
    expect(rankingIds).not.toContain(lojaB.produto1Id);
    expect(semVisitaIds).toContain(lojaA.produto2Id);
    expect(semVisitaIds).not.toContain(lojaB.produto1Id);
  });

  // 9. Serie com zeros e dias=7/30/90 com o numero certo de itens
  it("9. serie temporal com zeros e dias=7, 30 e 90 com o numero exato de itens", async () => {
    const ind7 = await indicadoresDaLoja(lojaA.id, 7);
    expect(ind7.dias).toBe(7);
    expect(ind7.serie).toHaveLength(7);
    for (const item of ind7.serie) {
      expect(typeof item.dia).toBe("string");
      expect(item.dia).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(typeof item.visitas).toBe("number");
      expect(typeof item.cliques).toBe("number");
    }

    const ind30 = await indicadoresDaLoja(lojaA.id, 30);
    expect(ind30.dias).toBe(30);
    expect(ind30.serie).toHaveLength(30);

    const ind90 = await indicadoresDaLoja(lojaA.id, 90);
    expect(ind90.dias).toBe(90);
    expect(ind90.serie).toHaveLength(90);
  });

  // 10. Conversao 0 sem visitas
  it("10. conversao e 0 quando nao ha visitas", async () => {
    const indC = await indicadoresDaLoja(lojaC.id, 7);
    expect(indC.totais.visitas).toBe(0);
    expect(indC.totais.cliquesQueroEste).toBe(0);
    expect(indC.totais.conversao).toBe(0);
  });

  // 11. Retencao apaga linha antiga (500 dias atras)
  it("11. retencao apaga linha com mais de 400 dias", async () => {
    // Insere registro de 500 dias atras diretamente com papel dono
    await sqlDono`
      INSERT INTO eventos_dia (loja_id, dia, tipo, quantidade)
      VALUES (${lojaA.id}, ((now() AT TIME ZONE 'America/Sao_Paulo')::date - 500), 'visita', 10)
    `;

    // Executa a limpeza
    const deletados = await limparEventosAntigos();
    expect(deletados).toBeGreaterThanOrEqual(1);

    // Verifica que nao ha mais registros antigos
    const antigas = await sqlDono`
      SELECT *
      FROM eventos_dia
      WHERE loja_id = ${lojaA.id}
        AND dia <= ((now() AT TIME ZONE 'America/Sao_Paulo')::date - 400)
    `;
    expect(antigas.length).toBe(0);
  });
});
