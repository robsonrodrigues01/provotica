/**
 * Testes das funcoes de gestao de lojas da Fase 1: packages/db/test/lojas.test.ts
 *
 * Casos cobertos (conforme docs/historico/tarefas-f1/Cofre2.md e docs/historico/BRIEFING-F1.md):
 * 1. Criar loja com sucesso e verificar dados e configuracao inicial
 * 2. Consulta de slug_status (livre, invalido, ocupado, bloqueado)
 * 3. Tentativa de criar loja com slug ocupado -> ErroLoja('slug_ocupado')
 * 4. Tentativa de criar loja com slug invalido -> ErroLoja('slug_invalido')
 * 5. Tentativa de criar loja com slug bloqueado por outra loja -> ErroLoja('slug_bloqueado')
 * 6. Usuario que ja tem loja tenta criar outra -> ErroLoja('usuario_ja_tem_loja')
 * 7. Whatsapp invalido -> ErroLoja('whatsapp_invalido')
 * 8. Nome invalido (< 2 caracteres) -> ErroLoja('nome_invalido')
 * 9. Plano invalido -> ErroLoja('plano_invalido')
 * 10. Troca de slug por quem nao e dono -> ErroLoja('sem_permissao')
 * 11. Troca de slug para o mesmo atual -> ErroLoja('slug_igual')
 * 12. Troca de slug com sucesso:
 *     - Antigo para de resolver na hora
 *     - Antigo fica bloqueado por 30 dias para outras lojas
 *     - A mesma loja pode voltar ao slug antigo
 *     - Ao voltar, a linha e removida de slugs_bloqueados
 * 13. Bloqueio vencido liberado:
 *     - Alterando liberado_em para o passado via conexao do dono, slug volta a ser 'livre'
 *     - Outra loja consegue assumir o slug liberado
 * 14. lojaDoUsuario retorna null para usuario sem loja e dados corretos para dono
 * 15. Teardown limpa todas as lojas e dados criados
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import postgres, { type Sql } from "postgres";
import { readFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import dns from "node:dns";

if (typeof dns.setDefaultResultOrder === "function") {
  dns.setDefaultResultOrder("ipv4first");
}

import {
  criarLoja,
  trocarSlug,
  slugStatus,
  lojaDoUsuario,
  lojasDoUsuario,
  lojaDoUsuarioPorId,
  resolverLojaPorSlug,
  ErroLoja,
  closeAll,
} from "../src/index";

const __dirname = dirname(fileURLToPath(import.meta.url));

async function carregarEnvLocal(): Promise<void> {
  const envPath = join(__dirname, "..", "..", "..", ".env.local");
  try {
    const content = await readFile(envPath, "utf-8");
    for (const linha of content.split("\n")) {
      const match = linha.match(/^([A-Z_][A-Z0-9_]*)="?([^"\r\n]*)"?$/);
      if (match) {
        const [, chave, valor] = match;
        if (!process.env[chave]) process.env[chave] = valor;
      }
    }
  } catch {
    // Variaveis ja no ambiente
  }
}

function rand(): string {
  return Math.random().toString(36).slice(2, 9);
}

let sqlDono: Sql;
const lojasParaLimpar = new Set<string>();
const slugsParaLimpar = new Set<string>();

beforeAll(async () => {
  await carregarEnvLocal();
  const urlDono = process.env.DATABASE_URL;
  if (!urlDono) throw new Error("DATABASE_URL nao definida");
  sqlDono = postgres(urlDono);
});

afterAll(async () => {
  if (sqlDono) {
    const ids = Array.from(lojasParaLimpar);
    const slugs = Array.from(slugsParaLimpar);

    if (ids.length > 0) {
      await sqlDono`DELETE FROM configuracoes_loja WHERE loja_id IN ${sqlDono(ids)}`;
      await sqlDono`DELETE FROM produto_fotos WHERE loja_id IN ${sqlDono(ids)}`;
      await sqlDono`DELETE FROM produtos WHERE loja_id IN ${sqlDono(ids)}`;
      await sqlDono`DELETE FROM slugs_bloqueados WHERE loja_id IN ${sqlDono(ids)}`;
      await sqlDono`DELETE FROM lojas WHERE id IN ${sqlDono(ids)}`;
    }
    if (slugs.length > 0) {
      await sqlDono`DELETE FROM slugs_bloqueados WHERE slug IN ${sqlDono(slugs)}`;
    }
    await sqlDono.end();
  }
  await closeAll();
});

describe("Gestao de Lojas (Fase 1)", () => {
  describe("slugStatus", () => {
    it("deve retornar 'livre' para slug valido e disponivel", async () => {
      const slug = `otica-nova-${rand()}`;
      slugsParaLimpar.add(slug);
      const status = await slugStatus(slug);
      expect(status).toBe("livre");
    });

    it("deve retornar 'invalido' para formatos fora do padrao", async () => {
      expect(await slugStatus("ab")).toBe("invalido"); // menos de 3 caracteres
      expect(await slugStatus("-invalido-")).toBe("invalido"); // traco no inicio/fim
      expect(await slugStatus("com_underline")).toBe("invalido");
      expect(await slugStatus("OTICA-MAIUSCULA")).toBe("invalido");
      expect(await slugStatus("com espaco")).toBe("invalido");
    });
  });

  describe("criarLoja", () => {
    it("cria loja com sucesso e inicializa configuracoes_loja", async () => {
      const userId = `usr-${rand()}`;
      const slug = `otica-${rand()}`;
      slugsParaLimpar.add(slug);

      const lojaId = await criarLoja({
        userId,
        nome: "Otica Visao Clara",
        whatsapp: "5511988887777",
        slug,
        plano: "vitrine",
      });

      lojasParaLimpar.add(lojaId);
      expect(lojaId).toMatch(/^[0-9a-f-]{36}$/);

      // Consulta lojaDoUsuario
      const loja = await lojaDoUsuario(userId);
      expect(loja).not.toBeNull();
      expect(loja?.id).toBe(lojaId);
      expect(loja?.slug).toBe(slug);
      expect(loja?.nome).toBe("Otica Visao Clara");
      expect(loja?.plano).toBe("vitrine");
      expect(loja?.whatsapp).toBe("5511988887777");

      // Verifica se configuracoes_loja foi criada
      const [config] = await sqlDono`
        SELECT loja_id FROM configuracoes_loja WHERE loja_id = ${lojaId}
      `;
      expect(config).toBeDefined();
      expect(config.loja_id).toBe(lojaId);
    });

    it("falha com sem_permissao se user_id for vazio", async () => {
      const slug = `otica-sem-user-${rand()}`;
      slugsParaLimpar.add(slug);

      await expect(
        criarLoja({
          userId: "",
          nome: "Otica Sem Usuario",
          whatsapp: "11987654321",
          slug,
        }),
      ).rejects.toMatchObject({
        name: "ErroLoja",
        codigo: "sem_permissao",
      });

      await expect(
        criarLoja({
          userId: "   ",
          nome: "Otica Sem Usuario Espacos",
          whatsapp: "11987654321",
          slug: `otica-espacos-${rand()}`,
        }),
      ).rejects.toMatchObject({
        name: "ErroLoja",
        codigo: "sem_permissao",
      });
    });

    it("duas criarLoja simultaneas com o mesmo slug: exatamente uma passa e a outra da ErroLoja slug_ocupado", async () => {
      const user1 = `usr-simult-1-${rand()}`;
      const user2 = `usr-simult-2-${rand()}`;
      const slug = `otica-simult-${rand()}`;
      slugsParaLimpar.add(slug);

      const [res1, res2] = await Promise.allSettled([
        criarLoja({
          userId: user1,
          nome: "Otica Concorrente 1",
          whatsapp: "11988881111",
          slug,
        }),
        criarLoja({
          userId: user2,
          nome: "Otica Concorrente 2",
          whatsapp: "11988882222",
          slug,
        }),
      ]);

      const passou = [res1, res2].filter((r) => r.status === "fulfilled");
      const falhou = [res1, res2].filter((r) => r.status === "rejected");

      expect(passou).toHaveLength(1);
      expect(falhou).toHaveLength(1);

      const lojaIdCriada = (passou[0] as PromiseFulfilledResult<string>).value;
      lojasParaLimpar.add(lojaIdCriada);

      const erro = (falhou[0] as PromiseRejectedResult).reason;
      expect(erro).toBeInstanceOf(ErroLoja);
      expect(erro.codigo).toBe("slug_ocupado");
    });

    it("falha com slug_ocupado ao tentar criar com slug existente", async () => {
      const user1 = `usr-${rand()}`;
      const user2 = `usr-${rand()}`;
      const slug = `otica-duplicada-${rand()}`;
      slugsParaLimpar.add(slug);

      const lojaId1 = await criarLoja({
        userId: user1,
        nome: "Otica Original",
        whatsapp: "11987654321",
        slug,
      });
      lojasParaLimpar.add(lojaId1);

      await expect(
        criarLoja({
          userId: user2,
          nome: "Otica Tentativa",
          whatsapp: "11987654322",
          slug,
        }),
      ).rejects.toMatchObject({
        name: "ErroLoja",
        codigo: "slug_ocupado",
      });
    });

    it("falha com slug_invalido para formato incorreto", async () => {
      const userId = `usr-${rand()}`;
      await expect(
        criarLoja({
          userId,
          nome: "Otica Formato Ruim",
          whatsapp: "11987654321",
          slug: "a",
        }),
      ).rejects.toMatchObject({
        name: "ErroLoja",
        codigo: "slug_invalido",
      });
    });

    it("permite criar uma segunda Loja para o mesmo Lojista e lista ambas com isolamento por dono", async () => {
      const userId = `usr-multi-${rand()}`;
      const outroUserId = `usr-outro-${rand()}`;
      const slug1 = `otica-primeira-${rand()}`;
      const slug2 = `otica-segunda-${rand()}`;
      slugsParaLimpar.add(slug1);
      slugsParaLimpar.add(slug2);

      const lojaId1 = await criarLoja({
        userId,
        nome: "Primeira Loja",
        whatsapp: "11911112222",
        slug: slug1,
      });
      lojasParaLimpar.add(lojaId1);

      const lojaId2 = await criarLoja({
        userId,
        nome: "Segunda Loja",
        whatsapp: "11911112222",
        slug: slug2,
      });
      lojasParaLimpar.add(lojaId2);

      const lojas = await lojasDoUsuario(userId);
      expect(lojas.map((l) => l.id)).toEqual([lojaId1, lojaId2]);

      const segunda = await lojaDoUsuarioPorId(userId, lojaId2);
      expect(segunda?.id).toBe(lojaId2);
      expect(segunda?.slug).toBe(slug2);

      const vazamento = await lojaDoUsuarioPorId(outroUserId, lojaId2);
      expect(vazamento).toBeNull();
    });

    it("falha com whatsapp_invalido para formato fora de 10 a 13 digitos", async () => {
      const userId = `usr-${rand()}`;
      const slug = `otica-whats-${rand()}`;
      slugsParaLimpar.add(slug);

      await expect(
        criarLoja({
          userId,
          nome: "Otica Whats Invalido",
          whatsapp: "123", // curto demais
          slug,
        }),
      ).rejects.toMatchObject({
        name: "ErroLoja",
        codigo: "whatsapp_invalido",
      });

      await expect(
        criarLoja({
          userId,
          nome: "Otica Whats Invalido 2",
          whatsapp: "11999998888letras",
          slug,
        }),
      ).rejects.toMatchObject({
        name: "ErroLoja",
        codigo: "whatsapp_invalido",
      });
    });

    it("falha com nome_invalido para nomes com menos de 2 caracteres", async () => {
      const userId = `usr-${rand()}`;
      const slug = `otica-nome-${rand()}`;
      slugsParaLimpar.add(slug);

      await expect(
        criarLoja({
          userId,
          nome: "X",
          whatsapp: "11987654321",
          slug,
        }),
      ).rejects.toMatchObject({
        name: "ErroLoja",
        codigo: "nome_invalido",
      });
    });

    it("falha com plano_invalido para plano nao existente no check", async () => {
      const userId = `usr-${rand()}`;
      const slug = `otica-plano-${rand()}`;
      slugsParaLimpar.add(slug);

      await expect(
        criarLoja({
          userId,
          nome: "Otica Plano Inexistente",
          whatsapp: "11987654321",
          slug,
          plano: "super_premium_gold",
        }),
      ).rejects.toMatchObject({
        name: "ErroLoja",
        codigo: "plano_invalido",
      });
    });
  });

  describe("trocarSlug", () => {
    it("falha com sem_permissao se outro usuario tentar trocar o slug", async () => {
      const donoUserId = `usr-dono-${rand()}`;
      const atacanteUserId = `usr-atacante-${rand()}`;
      const slugInicial = `otica-original-${rand()}`;
      const novoSlug = `otica-tentativa-${rand()}`;
      slugsParaLimpar.add(slugInicial);
      slugsParaLimpar.add(novoSlug);

      const lojaId = await criarLoja({
        userId: donoUserId,
        nome: "Otica do Dono",
        whatsapp: "11987654321",
        slug: slugInicial,
      });
      lojasParaLimpar.add(lojaId);

      await expect(
        trocarSlug({
          userId: atacanteUserId,
          lojaId,
          novoSlug,
        }),
      ).rejects.toMatchObject({
        name: "ErroLoja",
        codigo: "sem_permissao",
      });
    });

    it("falha com slug_igual se tentar trocar para o mesmo slug atual", async () => {
      const userId = `usr-${rand()}`;
      const slug = `otica-mesma-${rand()}`;
      slugsParaLimpar.add(slug);

      const lojaId = await criarLoja({
        userId,
        nome: "Otica Mesma",
        whatsapp: "11987654321",
        slug,
      });
      lojasParaLimpar.add(lojaId);

      await expect(
        trocarSlug({
          userId,
          lojaId,
          novoSlug: slug,
        }),
      ).rejects.toMatchObject({
        name: "ErroLoja",
        codigo: "slug_igual",
      });
    });

    it("fluxo completo de troca de slug, bloqueio de 30 dias e retorno ao antigo", async () => {
      const userA = `usr-a-${rand()}`;
      const userB = `usr-b-${rand()}`;
      const slug1 = `otica-troca-1-${rand()}`;
      const slug2 = `otica-troca-2-${rand()}`;
      slugsParaLimpar.add(slug1);
      slugsParaLimpar.add(slug2);

      // Loja A criada com slug1
      const lojaAId = await criarLoja({
        userId: userA,
        nome: "Loja A",
        whatsapp: "11911111111",
        slug: slug1,
      });
      lojasParaLimpar.add(lojaAId);

      // Loja B criada para tentar roubar slugs
      const lojaBId = await criarLoja({
        userId: userB,
        nome: "Loja B",
        whatsapp: "11922222222",
        slug: `loja-b-${rand()}`,
      });
      lojasParaLimpar.add(lojaBId);

      // 1. Troca slug1 -> slug2
      const resultadoTroca = await trocarSlug({
        userId: userA,
        lojaId: lojaAId,
        novoSlug: slug2,
      });
      expect(resultadoTroca).toBe(slug2);

      // 2. Antigo (slug1) para de resolver na hora
      const resolucaoAntigo = await resolverLojaPorSlug(slug1);
      expect(resolucaoAntigo).toBeNull();

      // 3. Novo (slug2) passa a resolver
      const resolucaoNovo = await resolverLojaPorSlug(slug2);
      expect(resolucaoNovo).not.toBeNull();
      expect(resolucaoNovo?.id).toBe(lojaAId);

      // 4. slug1 fica 'bloqueado' para outras lojas (ou sem informar loja)
      const statusParaOutros = await slugStatus(slug1);
      expect(statusParaOutros).toBe("bloqueado");

      const statusParaLojaB = await slugStatus(slug1, lojaBId);
      expect(statusParaLojaB).toBe("bloqueado");

      // Loja B tenta criar loja ou trocar para slug1 -> slug_bloqueado
      await expect(
        trocarSlug({
          userId: userB,
          lojaId: lojaBId,
          novoSlug: slug1,
        }),
      ).rejects.toMatchObject({
        name: "ErroLoja",
        codigo: "slug_bloqueado",
      });

      // 5. Para a propria loja A, o slug1 aparece como 'livre'
      const statusParaDona = await slugStatus(slug1, lojaAId);
      expect(statusParaDona).toBe("livre");

      // 6. A mesma loja volta ao slug antigo (slug2 -> slug1)
      const voltaAoAntigo = await trocarSlug({
        userId: userA,
        lojaId: lojaAId,
        novoSlug: slug1,
      });
      expect(voltaAoAntigo).toBe(slug1);

      // Ao voltar, a linha de slug1 em slugs_bloqueados e removida
      const [linhaSlug1] = await sqlDono`
        SELECT slug FROM slugs_bloqueados WHERE slug = ${slug1} AND loja_id = ${lojaAId}
      `;
      expect(linhaSlug1).toBeUndefined();

      // E slug2 agora e quem esta bloqueado por 30 dias
      const [linhaSlug2] = await sqlDono`
        SELECT slug, liberado_em > NOW() AS ainda_bloqueado
        FROM slugs_bloqueados
        WHERE slug = ${slug2} AND loja_id = ${lojaAId}
      `;
      expect(linhaSlug2).toBeDefined();
      expect(linhaSlug2.ainda_bloqueado).toBe(true);
    });

    it("bloqueio vencido e liberado para outras lojas", async () => {
      const userA = `usr-exp-a-${rand()}`;
      const userB = `usr-exp-b-${rand()}`;
      const slugOrig = `otica-exp-1-${rand()}`;
      const slugNovo = `otica-exp-2-${rand()}`;
      slugsParaLimpar.add(slugOrig);
      slugsParaLimpar.add(slugNovo);

      const lojaAId = await criarLoja({
        userId: userA,
        nome: "Loja A Exp",
        whatsapp: "11933333333",
        slug: slugOrig,
      });
      lojasParaLimpar.add(lojaAId);

      // Troca slugOrig -> slugNovo
      await trocarSlug({
        userId: userA,
        lojaId: lojaAId,
        novoSlug: slugNovo,
      });

      // Confere que esta bloqueado
      expect(await slugStatus(slugOrig)).toBe("bloqueado");

      // Simula o tempo alterando liberado_em para o passado com a conexao do dono
      await sqlDono`
        UPDATE slugs_bloqueados
        SET liberado_em = NOW() - INTERVAL '1 hour'
        WHERE slug = ${slugOrig}
      `;

      // Agora o slug vencido deve constar como 'livre'
      expect(await slugStatus(slugOrig)).toBe("livre");

      // Usuario B consegue criar uma nova loja com este slug expirado
      const lojaBId = await criarLoja({
        userId: userB,
        nome: "Loja B Reuso",
        whatsapp: "11944444444",
        slug: slugOrig,
      });
      lojasParaLimpar.add(lojaBId);

      const resolucao = await resolverLojaPorSlug(slugOrig);
      expect(resolucao?.id).toBe(lojaBId);
    });
  });

  describe("lojaDoUsuario", () => {
    it("retorna null para usuario sem loja", async () => {
      const loja = await lojaDoUsuario(`usr-inexistente-${rand()}`);
      expect(loja).toBeNull();
    });
  });
});
