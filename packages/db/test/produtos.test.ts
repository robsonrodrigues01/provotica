/**
 * Testes de produtos e configuracoes da Fase 2: packages/db/test/produtos.test.ts
 *
 * Casos cobertos (conforme docs/historico/tarefas-f2/Cofre3.md e docs/historico/BRIEFING-F2.md):
 * 1. CRUD de produto: criar, listar, obter, atualizar, remover.
 * 2. Checks do banco: publico invalido, desconto 101, medidas invalidas, preco negativo.
 * 3. O plano Vitrine nao limita armacoes.
 * 4. Limite de fotos extras (maximo 8).
 * 6. Isolamento RLS entre Loja A e Loja B: listagem, busca, atualizacao, remocao, fotos e configuracoes.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import dns from "node:dns";

if (typeof dns.setDefaultResultOrder === "function") {
  dns.setDefaultResultOrder("ipv4first");
}
import {
  getSqlOwner,
  closeAll,
  withLoja,
  ErroLoja,
  criarProduto,
  listarProdutos,
  obterProduto,
  atualizarProduto,
  removerProduto,
  contarProdutos,
  obterConfiguracoes,
  salvarConfiguracoes,
  CONFIGURACOES_PADRAO,
  reintentarConexao,
} from "../src/index";
import { limiteArmacoes } from "@provotica/billing";

const prefixo = `test-p-${randomUUID().slice(0, 8)}`;

const lojaEssencialId = randomUUID();
const lojaProfissionalId = randomUUID();
const lojaRedeId = randomUUID();
const lojaIlimitadoId = randomUUID();
const lojaAId = randomUUID();
const lojaBId = randomUUID();
const lojaConcorrenteId = randomUUID();

const todasLojas = [
  { id: lojaEssencialId, slug: `${prefixo}-essencial`, nome: "Loja Essencial", plano: "vitrine", whatsapp: "11999990001" },
  { id: lojaProfissionalId, slug: `${prefixo}-profissional`, nome: "Loja Profissional", plano: "vitrine", whatsapp: "11999990002" },
  { id: lojaRedeId, slug: `${prefixo}-rede`, nome: "Loja Rede", plano: "vitrine", whatsapp: "11999990003" },
  { id: lojaIlimitadoId, slug: `${prefixo}-ilimitado`, nome: "Loja Ilimitado", plano: "vitrine", whatsapp: "11999990004" },
  { id: lojaAId, slug: `${prefixo}-a`, nome: "Loja A", plano: "vitrine", whatsapp: "11999990005" },
  { id: lojaBId, slug: `${prefixo}-b`, nome: "Loja B", plano: "vitrine", whatsapp: "11999990006" },
  { id: lojaConcorrenteId, slug: `${prefixo}-concorrente`, nome: "Loja Concorrente", plano: "vitrine", whatsapp: "11999990007" },
];

describe("Produtos e Configuracoes da Fase 2 (@provotica/db)", () => {
  beforeAll(async () => {
    const owner = getSqlOwner();
    await reintentarConexao(async () => {
      await owner`
        INSERT INTO lojas (id, slug, nome, plano, whatsapp)
        VALUES ${owner(todasLojas.map((l) => [l.id, l.slug, l.nome, l.plano, l.whatsapp]))}
      `;
    });
  }, 60000);

  afterAll(async () => {
    const owner = getSqlOwner();
    const ids = todasLojas.map((l) => l.id);
    await reintentarConexao(async () => {
      await owner`DELETE FROM produto_fotos WHERE loja_id = ANY(${ids})`;
      await owner`DELETE FROM produtos WHERE loja_id = ANY(${ids})`;
      await owner`DELETE FROM configuracoes_loja WHERE loja_id = ANY(${ids})`;
      await owner`DELETE FROM slugs_bloqueados WHERE loja_id = ANY(${ids})`;
      await owner`DELETE FROM lojas WHERE id = ANY(${ids})`;
    });
    await closeAll();
  }, 60000);

  describe("1. CRUD completo de produto", () => {
    let produtoId: string;

    it("cria um produto completo com fotos extras e retorna o id", async () => {
      produtoId = await criarProduto(lojaEssencialId, {
        marca: "Ray-Ban",
        nome: "Aviator Classic",
        descricao: "Classico modelo aviador",
        tipo: "solar",
        publico: "unissex",
        precoCentavos: 59900,
        descontoPercentual: 10,
        corArmacao: "Dourado",
        corLente: "Verde G-15",
        material: "Metal",
        medidaFrenteMm: 140.0,
        medidaHasteMm: 145.0,
        medidaPonteMm: 14.0,
        fotoFrenteChave: `lojas/${lojaEssencialId}/foto_frente/frente1.jpg`,
        fotoLadoChave: `lojas/${lojaEssencialId}/foto_lado/lado1.jpg`,
        glbChave: `lojas/${lojaEssencialId}/glb/modelo1.glb`,
        glbTamanhoBytes: 1048576,
        fotosExtras: [
          { chave: `lojas/${lojaEssencialId}/foto_extra/extra1.jpg`, ordem: 1 },
          { chave: `lojas/${lojaEssencialId}/foto_extra/extra2.jpg`, ordem: 2 },
        ],
      });

      expect(typeof produtoId).toBe("string");
      expect(produtoId.length).toBeGreaterThan(10);
    });

    it("obtem os detalhes do produto com fotos extras ordenadas", async () => {
      const prod = await obterProduto(lojaEssencialId, produtoId);
      expect(prod).not.toBeNull();
      expect(prod?.marca).toBe("Ray-Ban");
      expect(prod?.nome).toBe("Aviator Classic");
      expect(prod?.tipo).toBe("solar");
      expect(prod?.publico).toBe("unissex");
      expect(prod?.precoCentavos).toBe(59900);
      expect(prod?.descontoPercentual).toBe(10);
      expect(prod?.medidaFrenteMm).toBe(140.0);
      expect(prod?.medidaHasteMm).toBe(145.0);
      expect(prod?.medidaPonteMm).toBe(14.0);
      expect(prod?.fotoFrenteChave).toBe(`lojas/${lojaEssencialId}/foto_frente/frente1.jpg`);
      expect(prod?.glbChave).toBe(`lojas/${lojaEssencialId}/glb/modelo1.glb`);
      expect(prod?.fotosExtras.length).toBe(2);
      expect(prod?.fotosExtras[0].ordem).toBe(1);
      expect(prod?.fotosExtras[1].ordem).toBe(2);
    });

    it("lista produtos da loja contendo o produto criado", async () => {
      const lista = await listarProdutos(lojaEssencialId);
      expect(lista.length).toBeGreaterThanOrEqual(1);
      const item = lista.find((p) => p.id === produtoId);
      expect(item).toBeDefined();
      expect(item?.nome).toBe("Aviator Classic");
      expect(item?.temGlb).toBe(true);
      expect(item?.precoCentavos).toBe(59900);
      expect(item?.criadoEm).toBeDefined();
    });

    it("atualiza o produto e retorna as chaves antigas substituidas", async () => {
      const res = await atualizarProduto(lojaEssencialId, produtoId, {
        nome: "Aviator Gold",
        precoCentavos: 62900,
        glbChave: `lojas/${lojaEssencialId}/glb/modelo1_v2.glb`,
        fotosExtras: [
          { chave: `lojas/${lojaEssencialId}/foto_extra/extra1.jpg`, ordem: 0 },
          { chave: `lojas/${lojaEssencialId}/foto_extra/extra3.jpg`, ordem: 1 },
        ],
      });

      expect(res.chavesRemovidas).toContain(`lojas/${lojaEssencialId}/glb/modelo1.glb`);
      expect(res.chavesRemovidas).toContain(`lojas/${lojaEssencialId}/foto_extra/extra2.jpg`);

      const prodAtualizado = await obterProduto(lojaEssencialId, produtoId);
      expect(prodAtualizado?.nome).toBe("Aviator Gold");
      expect(prodAtualizado?.precoCentavos).toBe(62900);
      expect(prodAtualizado?.glbChave).toBe(`lojas/${lojaEssencialId}/glb/modelo1_v2.glb`);
      expect(prodAtualizado?.fotosExtras.length).toBe(2);
      expect(prodAtualizado?.fotosExtras.map((f) => f.chave)).toContain(`lojas/${lojaEssencialId}/foto_extra/extra3.jpg`);
    });

    it("remove o produto e devolve todas as chaves associadas", async () => {
      const res = await removerProduto(lojaEssencialId, produtoId);
      expect(res.chavesRemovidas).toContain(`lojas/${lojaEssencialId}/foto_frente/frente1.jpg`);
      expect(res.chavesRemovidas).toContain(`lojas/${lojaEssencialId}/foto_lado/lado1.jpg`);
      expect(res.chavesRemovidas).toContain(`lojas/${lojaEssencialId}/glb/modelo1_v2.glb`);
      expect(res.chavesRemovidas).toContain(`lojas/${lojaEssencialId}/foto_extra/extra1.jpg`);
      expect(res.chavesRemovidas).toContain(`lojas/${lojaEssencialId}/foto_extra/extra3.jpg`);

      const prodRemovido = await obterProduto(lojaEssencialId, produtoId);
      expect(prodRemovido).toBeNull();

      const lista = await listarProdutos(lojaEssencialId);
      expect(lista.find((p) => p.id === produtoId)).toBeUndefined();
    });
  });

  describe("2. Validacao de constraints do banco (CHECKS)", () => {
    it("recusa publico invalido", async () => {
      await expect(
        criarProduto(lojaEssencialId, {
          marca: "Marca",
          nome: "Modelo Invalido",
          publico: "alien",
        }),
      ).rejects.toThrow();
    });

    it("recusa desconto percentual maior que 100", async () => {
      await expect(
        criarProduto(lojaEssencialId, {
          marca: "Marca",
          nome: "Modelo Invalido",
          descontoPercentual: 101,
        }),
      ).rejects.toThrow();
    });

    it("recusa desconto percentual negativo", async () => {
      await expect(
        criarProduto(lojaEssencialId, {
          marca: "Marca",
          nome: "Modelo Invalido",
          descontoPercentual: -1,
        }),
      ).rejects.toThrow();
    });

    it("recusa medida de frente negativa ou zero", async () => {
      await expect(
        criarProduto(lojaEssencialId, {
          marca: "Marca",
          nome: "Modelo Invalido",
          medidaFrenteMm: 0,
        }),
      ).rejects.toThrow();

      await expect(
        criarProduto(lojaEssencialId, {
          marca: "Marca",
          nome: "Modelo Invalido",
          medidaFrenteMm: -10,
        }),
      ).rejects.toThrow();
    });

    it("recusa medida de haste maior que 300mm", async () => {
      await expect(
        criarProduto(lojaEssencialId, {
          marca: "Marca",
          nome: "Modelo Invalido",
          medidaHasteMm: 301,
        }),
      ).rejects.toThrow();
    });

    it("recusa preco centavos negativo", async () => {
      await expect(
        criarProduto(lojaEssencialId, {
          marca: "Marca",
          nome: "Modelo Invalido",
          precoCentavos: -50,
        }),
      ).rejects.toThrow();
    });
  });

  describe("3. Plano Vitrine nao limita armacoes", () => {
    it("a loja passa de 200 armacoes sem erro", async () => {
      const owner = getSqlOwner();
      await owner`DELETE FROM produtos WHERE loja_id = ${lojaIlimitadoId}`;

      await owner`
        INSERT INTO produtos (loja_id, nome, marca)
        SELECT ${lojaIlimitadoId}, 'Armacao ' || g, 'Vitrine'
        FROM generate_series(1, 200) AS g
      `;

      const id201 = await criarProduto(lojaIlimitadoId, {
        marca: "Vitrine",
        nome: "Armacao 201",
      });

      expect(typeof id201).toBe("string");
      expect(await contarProdutos(lojaIlimitadoId)).toBe(201);
      expect(limiteArmacoes("vitrine")).toBeNull();
    });
  });

  describe("4. Limite de fotos extras (maximo 8)", () => {
    it("recusa criacao com mais de 8 fotos extras com erro limite_fotos", async () => {
      const fotosNovas = Array.from({ length: 9 }, (_, i) => ({
        chave: `lojas/${lojaAId}/foto_extra/foto_${i}.jpg`,
        ordem: i,
      }));

      let erroCapturado: unknown;
      try {
        await criarProduto(lojaAId, {
          marca: "Marca",
          nome: "Muitas Fotos",
          fotosExtras: fotosNovas,
        });
      } catch (err) {
        erroCapturado = err;
      }

      expect(erroCapturado).toBeInstanceOf(ErroLoja);
      expect((erroCapturado as ErroLoja).codigo).toBe("limite_fotos");
    });

    it("permite exatamente 8 fotos e barra a nona insercao", async () => {
      const oitoFotos = Array.from({ length: 8 }, (_, i) => ({
        chave: `lojas/${lojaAId}/foto_extra/oito_${i}.jpg`,
        ordem: i,
      }));

      const prodId = await criarProduto(lojaAId, {
        marca: "Marca",
        nome: "Exatamente Oito",
        fotosExtras: oitoFotos,
      });

      const prod = await obterProduto(lojaAId, prodId);
      expect(prod?.fotosExtras.length).toBe(8);

      let erroCapturado: unknown;
      try {
        await atualizarProduto(lojaAId, prodId, {
          fotosExtras: Array.from({ length: 9 }, (_, i) => ({
            chave: `lojas/${lojaAId}/foto_extra/nona_${i}.jpg`,
            ordem: i,
          })),
        });
      } catch (err) {
        erroCapturado = err;
      }

      expect(erroCapturado).toBeInstanceOf(ErroLoja);
      expect((erroCapturado as ErroLoja).codigo).toBe("limite_fotos");
    });
  });

  describe("6. Isolamento RLS entre Loja A e Loja B", () => {
    let prodBId: string;

    beforeAll(async () => {
      prodBId = await criarProduto(lojaBId, {
        marca: "Marca B",
        nome: "Oculos Exclusivo B",
        precoCentavos: 45000,
        fotoFrenteChave: `lojas/${lojaBId}/foto_frente/frente.jpg`,
      });
    });

    it("loja A nao lista produtos da loja B", async () => {
      const listaA = await listarProdutos(lojaAId);
      expect(listaA.some((p) => p.id === prodBId)).toBe(false);
    });

    it("loja A nao obtem produto da loja B (retorna null)", async () => {
      const obtido = await obterProduto(lojaAId, prodBId);
      expect(obtido).toBeNull();
    });

    it("loja A nao atualiza produto da loja B (0 chaves removidas e sem alteracao)", async () => {
      const res = await atualizarProduto(lojaAId, prodBId, {
        nome: "Tentativa de Alteracao por A",
      });
      expect(res.chavesRemovidas).toEqual([]);

      const prodBOriginal = await obterProduto(lojaBId, prodBId);
      expect(prodBOriginal?.nome).toBe("Oculos Exclusivo B");
    });

    it("loja A nao remove produto da loja B (0 chaves removidas e continua existindo)", async () => {
      const res = await removerProduto(lojaAId, prodBId);
      expect(res.chavesRemovidas).toEqual([]);

      const prodBOriginal = await obterProduto(lojaBId, prodBId);
      expect(prodBOriginal).not.toBeNull();
    });

    it("loja A nao consegue inserir foto com produto_id da loja B", async () => {
      await expect(
        withLoja(lojaAId, async (sql) => {
          await sql`
            INSERT INTO produto_fotos (loja_id, produto_id, chave, ordem)
            VALUES (${lojaAId}, ${prodBId}, 'lojas/a/foto_extra/invasao.jpg', 1)
          `;
        }),
      ).rejects.toThrow();
    });

    it("configuracoes de Loja A e Loja B sao separadas e loja sem linha devolve defaults", async () => {
      const configBInicial = await obterConfiguracoes(lojaBId);
      expect(configBInicial.corPrincipal).toBe(CONFIGURACOES_PADRAO.corPrincipal);
      expect(configBInicial.layout).toBe(CONFIGURACOES_PADRAO.layout);
      expect(configBInicial.mostrarPreco).toBe(true);

      const resSalvar = await salvarConfiguracoes(lojaAId, {
        corPrincipal: "#AABBCC",
        layout: "moderno",
        logoChave: `lojas/${lojaAId}/logo/logo1.png`,
      });
      expect(resSalvar.corPrincipal).toBe("#AABBCC");
      expect(resSalvar.layout).toBe("moderno");

      const configA = await obterConfiguracoes(lojaAId);
      expect(configA.corPrincipal).toBe("#AABBCC");
      expect(configA.layout).toBe("moderno");
      expect(configA.logoChave).toBe(`lojas/${lojaAId}/logo/logo1.png`);

      const configB = await obterConfiguracoes(lojaBId);
      expect(configB.corPrincipal).toBe(CONFIGURACOES_PADRAO.corPrincipal);
      expect(configB.layout).toBe(CONFIGURACOES_PADRAO.layout);

      const resLogo = await salvarConfiguracoes(lojaAId, {
        logoChave: `lojas/${lojaAId}/logo/logo2.png`,
      });
      expect(resLogo.chavesRemovidas).toContain(`lojas/${lojaAId}/logo/logo1.png`);
    });
  });
});
