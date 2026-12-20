import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { readFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { Sql } from "postgres";

import {
  withEmpresa,
  withLoja,
  getSqlApp,
  getSqlOwner,
  closeAll,
  reintentarConexao,
  PAPEL_EMPRESA_VALIDOS,
  STATUS_EMPRESA_VALIDOS,
  papelEmpresaTemPermissao,
  obterOperadorInternoPorUsuario,
  listarEmpresasInterno,
  obterEmpresaInterno,
  criarEmpresaInterno,
  atualizarEmpresaInterno,
  alterarStatusEmpresaInterno,
  listarAuditoriaInterna,
} from "../src/index";

const __dirname = dirname(fileURLToPath(import.meta.url));
const migrationPath = join(__dirname, "..", "migrations", "016_base_b2b_interno.sql");

describe("Base B2B + Operador Interno (contrato de schema, RLS e RBAC)", () => {
  it("migration 015 cria todas as tabelas B2B e internas com RLS ENABLE + FORCE e WITH CHECK", async () => {
    const sqlText = await readFile(migrationPath, "utf-8");

    const tabelas = [
      "empresas",
      "empresa_marcas",
      "empresa_membros",
      "operadores_internos",
      "auditoria_interna",
    ];

    for (const tabela of tabelas) {
      expect(sqlText).toMatch(new RegExp(`CREATE TABLE IF NOT EXISTS ${tabela}\\b`, "i"));
      expect(sqlText).toMatch(
        new RegExp(`ALTER TABLE ${tabela} ENABLE ROW LEVEL SECURITY`, "i"),
      );
      expect(sqlText).toMatch(
        new RegExp(`ALTER TABLE ${tabela} FORCE ROW LEVEL SECURITY`, "i"),
      );
    }

    // 4 papeis RBAC de empresa_membros
    expect(sqlText).toContain("'admin'");
    expect(sqlText).toContain("'dev'");
    expect(sqlText).toContain("'marketing'");
    expect(sqlText).toContain("'financeiro'");

    // Politicas de isolamento por app.empresa_id com NULLIF e WITH CHECK
    expect(sqlText).toContain("NULLIF(current_setting('app.empresa_id', true), '')::uuid");
    expect(sqlText).toMatch(/WITH CHECK\s*\(\s*id\s*=\s*NULLIF\(current_setting\('app\.empresa_id'/i);
    expect(sqlText).toMatch(/WITH CHECK\s*\(\s*empresa_id\s*=\s*NULLIF\(current_setting\('app\.empresa_id'/i);

    // Tabelas internas fechadas para provotica_app
    expect(sqlText).toMatch(/ON operadores_internos[\s\S]*USING\s*\(false\)[\s\S]*WITH CHECK\s*\(false\)/i);
    expect(sqlText).toMatch(/ON auditoria_interna[\s\S]*USING\s*\(false\)[\s\S]*WITH CHECK\s*\(false\)/i);
  });

  it("expoe os 4 papeis RBAC e os status validos de Empresa", () => {
    expect(PAPEL_EMPRESA_VALIDOS).toEqual(["admin", "dev", "marketing", "financeiro"]);
    expect(STATUS_EMPRESA_VALIDOS).toEqual([
      "ativa",
      "em_teste",
      "limite_atingido",
      "suspensa",
    ]);
  });

  it("aplica a matriz de permissoes RBAC corretamente para os 4 papeis", () => {
    // admin: tudo
    expect(papelEmpresaTemPermissao("admin", "equipe")).toBe(true);
    expect(papelEmpresaTemPermissao("admin", "faturamento")).toBe(true);
    expect(papelEmpresaTemPermissao("admin", "chaves")).toBe(true);
    expect(papelEmpresaTemPermissao("admin", "embed")).toBe(true);
    expect(papelEmpresaTemPermissao("admin", "marcas")).toBe(true);

    // dev: chaves, dominios, webhooks, jobs, biblioteca, sandbox
    expect(papelEmpresaTemPermissao("dev", "chaves")).toBe(true);
    expect(papelEmpresaTemPermissao("dev", "dominios")).toBe(true);
    expect(papelEmpresaTemPermissao("dev", "webhooks")).toBe(true);
    expect(papelEmpresaTemPermissao("dev", "jobs")).toBe(true);
    expect(papelEmpresaTemPermissao("dev", "equipe")).toBe(false);
    expect(papelEmpresaTemPermissao("dev", "faturamento")).toBe(false);
    expect(papelEmpresaTemPermissao("dev", "embed")).toBe(false);

    // marketing: embed e uso/analytics
    expect(papelEmpresaTemPermissao("marketing", "embed")).toBe(true);
    expect(papelEmpresaTemPermissao("marketing", "uso")).toBe(true);
    expect(papelEmpresaTemPermissao("marketing", "chaves")).toBe(false);
    expect(papelEmpresaTemPermissao("marketing", "faturamento")).toBe(false);
    expect(papelEmpresaTemPermissao("marketing", "equipe")).toBe(false);

    // financeiro: faturamento
    expect(papelEmpresaTemPermissao("financeiro", "faturamento")).toBe(true);
    expect(papelEmpresaTemPermissao("financeiro", "chaves")).toBe(false);
    expect(papelEmpresaTemPermissao("financeiro", "embed")).toBe(false);
    expect(papelEmpresaTemPermissao("financeiro", "equipe")).toBe(false);
  });

  it("exporta withEmpresa e operacoes internas", () => {
    expect(typeof withEmpresa).toBe("function");
    expect(typeof obterOperadorInternoPorUsuario).toBe("function");
    expect(typeof listarEmpresasInterno).toBe("function");
    expect(typeof obterEmpresaInterno).toBe("function");
    expect(typeof criarEmpresaInterno).toBe("function");
    expect(typeof atualizarEmpresaInterno).toBe("function");
    expect(typeof alterarStatusEmpresaInterno).toBe("function");
    expect(typeof listarAuditoriaInterna).toBe("function");
  });
});

const temBancoReal = Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL_APP);

describe.skipIf(!temBancoReal)("Base B2B + Operador Interno (RLS real e auditoria no Postgres)", () => {
  let sqlDono: Sql;
  let operadorId: string;
  let operadorUserId: string;
  let empresaAId: string;
  let empresaBId: string;
  let lojaId: string;
  const sufixo = Math.random().toString(36).slice(2, 10);

  beforeAll(async () => {
    sqlDono = getSqlOwner();
    operadorUserId = `op-user-${sufixo}`;

    await reintentarConexao(async () => {
      const [op] = await sqlDono<Array<{ id: string }>>`
        INSERT INTO operadores_internos (user_id, email, nome, ativo)
        VALUES (${operadorUserId}, ${`op-${sufixo}@provotica.com.br`}, 'Operador Teste', true)
        RETURNING id
      `;
      operadorId = op.id;

      const [loja] = await sqlDono<Array<{ id: string }>>`
        INSERT INTO lojas (slug, nome, whatsapp)
        VALUES (${`loja-iso-${sufixo}`}, 'Loja Isolamento B2B', '11900009999')
        RETURNING id
      `;
      lojaId = loja.id;

      const empA = await criarEmpresaInterno(operadorId, {
        nome: `Empresa A ${sufixo}`,
        plano: "Rede, negociado",
        status: "ativa",
        limiteArmacoesMes: 1500,
        limiteProvasMes: 50000,
        maxMarcas: 3,
        marcas: [{ nome: "Marca A1", cnpj: "11.111.111/0001-11" }],
      });
      empresaAId = empA.id;

      const empB = await criarEmpresaInterno(operadorId, {
        nome: `Empresa B ${sufixo}`,
        plano: "Sandbox",
        status: "em_teste",
        limiteArmacoesMes: 20,
        limiteProvasMes: 0,
        maxMarcas: 1,
        marcas: [{ nome: "Marca B1", cnpj: "22.222.222/0001-22" }],
      });
      empresaBId = empB.id;

      await sqlDono`
        INSERT INTO empresa_membros (empresa_id, email, nome, papel)
        VALUES
          (${empresaAId}, ${`admin-a-${sufixo}@a.com`}, 'Admin A', 'admin'),
          (${empresaBId}, ${`dev-b-${sufixo}@b.com`}, 'Dev B', 'dev')
      `;
    });
  }, 60_000);

  afterAll(async () => {
    if (sqlDono) {
      await reintentarConexao(async () => {
        if (operadorId) {
          await sqlDono`DELETE FROM auditoria_interna WHERE operador_id = ${operadorId}`;
        }
        const empIds = [empresaAId, empresaBId].filter(Boolean);
        if (empIds.length > 0) {
          await sqlDono`DELETE FROM empresas WHERE id = ANY(${empIds}::uuid[])`;
        }
        if (lojaId) {
          await sqlDono`DELETE FROM lojas WHERE id = ${lojaId}`;
        }
        if (operadorId) {
          await sqlDono`DELETE FROM operadores_internos WHERE id = ${operadorId}`;
        }
      });
    }
    await closeAll();
  }, 60_000);

  it("withEmpresa isola empresas, empresa_marcas e empresa_membros entre A e B", async () => {
    const empresasVisiveis = await withEmpresa(empresaAId, (sql) =>
      sql<Array<{ id: string }>>`SELECT id FROM empresas`,
    );
    expect(empresasVisiveis.map((e) => e.id)).toEqual([empresaAId]);

    const marcasVisiveis = await withEmpresa(empresaAId, (sql) =>
      sql<Array<{ empresa_id: string }>>`SELECT empresa_id FROM empresa_marcas`,
    );
    expect(marcasVisiveis.length).toBeGreaterThan(0);
    expect(marcasVisiveis.every((m) => m.empresa_id === empresaAId)).toBe(true);

    const membrosVisiveis = await withEmpresa(empresaAId, (sql) =>
      sql<Array<{ empresa_id: string }>>`SELECT empresa_id FROM empresa_membros`,
    );
    expect(membrosVisiveis.length).toBeGreaterThan(0);
    expect(membrosVisiveis.every((m) => m.empresa_id === empresaAId)).toBe(true);

    // INSERT cruzado falha por WITH CHECK
    await expect(
      withEmpresa(empresaAId, (sql) =>
        sql`INSERT INTO empresa_marcas (empresa_id, nome) VALUES (${empresaBId}, 'Invasao')`,
      ),
    ).rejects.toThrow();
  });

  it("isola Empresa de Loja e bloqueia tabelas internas em provotica_app", async () => {
    // withLoja nao ve empresas
    const empresasEmLoja = await withLoja(lojaId, (sql) =>
      sql<Array<{ id: string }>>`SELECT id FROM empresas`,
    );
    expect(empresasEmLoja).toHaveLength(0);

    // withEmpresa nao ve lojas
    const lojasEmEmpresa = await withEmpresa(empresaAId, (sql) =>
      sql<Array<{ id: string }>>`SELECT id FROM lojas`,
    );
    expect(lojasEmEmpresa).toHaveLength(0);

    // provotica_app sem contexto ve 0 linhas em tabelas B2B e internas
    const sqlApp = getSqlApp();
    expect(await sqlApp`SELECT id FROM empresas LIMIT 10`).toHaveLength(0);
    expect(await sqlApp`SELECT id FROM operadores_internos LIMIT 10`).toHaveLength(0);
    expect(await sqlApp`SELECT id FROM auditoria_interna LIMIT 10`).toHaveLength(0);
  });

  it("operacoes internas atualizam conta, suspendem/reativam e gravam auditoria_interna", async () => {
    const op = await obterOperadorInternoPorUsuario(operadorUserId);
    expect(op?.id).toBe(operadorId);

    const atualizada = await atualizarEmpresaInterno(operadorId, empresaAId, {
      precoArmacaoCentavos: 1200,
      precoProvaCentavos: 15,
      formaCobranca: "Faturado, boleto",
      limiteArmacoesMes: 2000,
      limiteProvasMes: 60000,
      limiteReqMin: 120,
      maxMarcas: 4,
      mostrarSeloProvotica: false,
      contratoAssinadoEm: "2026-01-15",
      dpaAssinadoEm: "2026-01-15",
    });
    expect(atualizada?.limiteArmacoesMes).toBe(2000);
    expect(atualizada?.limiteReqMin).toBe(120);
    expect(atualizada?.mostrarSeloProvotica).toBe(false);

    const suspensa = await alterarStatusEmpresaInterno(operadorId, empresaAId, "suspensa");
    expect(suspensa?.status).toBe("suspensa");

    const reativada = await alterarStatusEmpresaInterno(operadorId, empresaAId, "ativa");
    expect(reativada?.status).toBe("ativa");

    const auditoria = await listarAuditoriaInterna(operadorId, { alvoId: empresaAId });
    const acoes = auditoria.map((a) => a.acao);
    expect(acoes).toContain("empresa.criar");
    expect(acoes).toContain("empresa.atualizar");
    expect(acoes).toContain("empresa.suspender");
    expect(acoes).toContain("empresa.reativar");
  });
});
