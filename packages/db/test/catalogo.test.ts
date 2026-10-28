/**
 * Testes das consultas publicas de catalogo e produtos da Fase 3: packages/db/test/catalogo.test.ts
 *
 * Casos cobertos (conforme docs/historico/tarefas-f3/Cofre4.md e docs/historico/BRIEFING-F3.md):
 * 1. Catalogo da loja A traz so produtos de A (B tem produtos diferentes)
 * 2. Slug inexistente devolve null (catalogo e produto)
 * 3. Slug antigo bloqueado (apos trocarSlug) devolve null
 * 4. Loja sem produtos devolve lista vazia
 * 5. Preco oculto (mostrarPreco=false): objeto NAO tem chaves precoCentavos nem descontoPercentual (verificado com 'in')
 * 6. Desconto oculto mas preco visivel (mostrarPreco=true, mostrarDesconto=false): tem precoCentavos, NAO tem descontoPercentual
 * 7. Ambos visiveis (mostrarPreco=true, mostrarDesconto=true): tem precoCentavos e descontoPercentual
 * 8. DTO nao contem nenhuma chave sensivel (dono_user_id, donoUserId, plano, email, loja_id) e whatsapp so digitos
 * 9. obterProdutoPublicoPorSlug com produto de OUTRA loja devolve null
 * 10. id invalido (nao uuid) devolve null sem lancar erro
 * 11. Fotos extras retornadas e ordenadas por ordem crescente
 * 12. Defaults de configuracao quando nao ha linha em configuracoes_loja
 * 13. Produtos ordenados por mais novos primeiro
 * 14. Catalogo nao inclui fotosExtras para ser leve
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
  criarProduto,
  salvarConfiguracoes,
  trocarSlug,
  obterCatalogoPorSlug,
  obterProdutoPublicoPorSlug,
  reintentarConexao,
} from "../src/index";

const prefixo = `test-cat-${randomUUID().slice(0, 8)}`;

const lojaAId = randomUUID();
const lojaBId = randomUUID();
const lojaVaziaId = randomUUID();
const lojaSemConfigId = randomUUID();
const lojaTrocaSlugId = randomUUID();
const lojaPrecoOcultoId = randomUUID();
const lojaDescontoOcultoId = randomUUID();

const donoUserPadrao = `user-${prefixo}`;

const todasLojas = [
  {
    id: lojaAId,
    slug: `${prefixo}-loja-a`,
    nome: "Ótica A Alfa",
    plano: "vitrine",
    whatsapp: "+55 (11) 98888-0001",
    dono_user_id: `${donoUserPadrao}-a`,
  },
  {
    id: lojaBId,
    slug: `${prefixo}-loja-b`,
    nome: "Ótica B Beta",
    plano: "vitrine",
    whatsapp: "11988880002",
    dono_user_id: `${donoUserPadrao}-b`,
  },
  {
    id: lojaVaziaId,
    slug: `${prefixo}-loja-vazia`,
    nome: "Ótica Vazia",
    plano: "vitrine",
    whatsapp: "11988880003",
    dono_user_id: `${donoUserPadrao}-vazia`,
  },
  {
    id: lojaSemConfigId,
    slug: `${prefixo}-loja-sem-config`,
    nome: "Ótica Sem Config",
    plano: "vitrine",
    whatsapp: "11988880004",
    dono_user_id: `${donoUserPadrao}-sem-config`,
  },
  {
    id: lojaTrocaSlugId,
    slug: `${prefixo}-loja-troca-orig`,
    nome: "Ótica Troca Slug",
    plano: "vitrine",
    whatsapp: "11988880005",
    dono_user_id: `${donoUserPadrao}-troca`,
  },
  {
    id: lojaPrecoOcultoId,
    slug: `${prefixo}-loja-preco-oculto`,
    nome: "Ótica Preço Oculto",
    plano: "vitrine",
    whatsapp: "11988880006",
    dono_user_id: `${donoUserPadrao}-preco-oculto`,
  },
  {
    id: lojaDescontoOcultoId,
    slug: `${prefixo}-loja-desconto-oculto`,
    nome: "Ótica Desconto Oculto",
    plano: "vitrine",
    whatsapp: "11988880007",
    dono_user_id: `${donoUserPadrao}-desconto-oculto`,
  },
];

let prodA1Id: string;
let prodA2Id: string;
let prodB1Id: string;
let prodPrecoOcultoId: string;
let prodDescontoOcultoId: string;

describe("Catalogo Publico da Fase 3 (@provotica/db)", () => {
  beforeAll(async () => {
    const owner = getSqlOwner();

    // 1. Cria todas as lojas de teste em um unico comando
    await reintentarConexao(async () => {
      await owner`
        INSERT INTO lojas (id, slug, nome, plano, whatsapp, dono_user_id)
        VALUES ${owner(
          todasLojas.map((l) => [l.id, l.slug, l.nome, l.plano, l.whatsapp, l.dono_user_id])
        )}
      `;
    });

    // 2. Garante configuracoes para Loja A (ambos visiveis por padrao)
    await salvarConfiguracoes(lojaAId, {
      corPrincipal: "#123456",
      layout: "moderno",
      mostrarPreco: true,
      mostrarDesconto: true,
      freteAtivo: true,
      freteTexto: "Frete Gratis Brasil",
      freteRegiao: "Todo o Brasil",
      mensagemQueroEste: "Gostei do modelo {modelo}",
    });

    // 3. Garante que Loja Sem Config nao tem linha em configuracoes_loja
    await reintentarConexao(async () => {
      await owner`DELETE FROM configuracoes_loja WHERE loja_id = ${lojaSemConfigId}`;
    });

    // 4. Configura Loja com Preco Oculto
    await salvarConfiguracoes(lojaPrecoOcultoId, {
      mostrarPreco: false,
      mostrarDesconto: true,
    });

    // 5. Configura Loja com Desconto Oculto mas Preco Visivel
    await salvarConfiguracoes(lojaDescontoOcultoId, {
      mostrarPreco: true,
      mostrarDesconto: false,
    });

    // 6. Cadastra produtos da Loja A (dois produtos para testar ordenacao e fotos extras)
    prodA1Id = await criarProduto(lojaAId, {
      marca: "Ray-Ban",
      nome: "Aviator Classic",
      tipo: "solar",
      publico: "unissex",
      precoCentavos: 59900,
      descontoPercentual: 10,
      fotoFrenteChave: `lojas/${lojaAId}/foto_frente/frente1.jpg`,
      fotoLadoChave: `lojas/${lojaAId}/foto_lado/lado1.jpg`,
      glbChave: `lojas/${lojaAId}/glb/modelo1.glb`,
      fotosExtras: [
        { chave: `lojas/${lojaAId}/foto_extra/extra2.jpg`, ordem: 2 },
        { chave: `lojas/${lojaAId}/foto_extra/extra0.jpg`, ordem: 0 },
        { chave: `lojas/${lojaAId}/foto_extra/extra1.jpg`, ordem: 1 },
      ],
    });

    // Pequeno delay para garantir timestamps distintos de criado_em
    await new Promise((r) => setTimeout(r, 100));

    prodA2Id = await criarProduto(lojaAId, {
      marca: "Oakley",
      nome: "Holbrook",
      tipo: "solar",
      publico: "masculino",
      precoCentavos: 45000,
      descontoPercentual: 0,
      fotoFrenteChave: `lojas/${lojaAId}/foto_frente/frente2.jpg`,
      fotoLadoChave: `lojas/${lojaAId}/foto_lado/lado2.jpg`,
    });

    // 7. Cadastra produto da Loja B
    prodB1Id = await criarProduto(lojaBId, {
      marca: "Prada",
      nome: "Cinema",
      tipo: "armacao_grau",
      publico: "feminino",
      precoCentavos: 120000,
      descontoPercentual: 15,
      fotoFrenteChave: `lojas/${lojaBId}/foto_frente/frente_b.jpg`,
      fotoLadoChave: `lojas/${lojaBId}/foto_lado/lado_b.jpg`,
    });

    // 8. Cadastra produto na Loja Preco Oculto
    prodPrecoOcultoId = await criarProduto(lojaPrecoOcultoId, {
      marca: "Gucci",
      nome: "Oculto 1",
      tipo: "solar",
      publico: "unissex",
      precoCentavos: 99900,
      descontoPercentual: 20,
      fotoFrenteChave: `lojas/${lojaPrecoOcultoId}/foto_frente/frente.jpg`,
      fotoLadoChave: `lojas/${lojaPrecoOcultoId}/foto_lado/lado.jpg`,
    });

    // 9. Cadastra produto na Loja Desconto Oculto
    prodDescontoOcultoId = await criarProduto(lojaDescontoOcultoId, {
      marca: "Vogue",
      nome: "Desconto Oculto 1",
      tipo: "armacao_grau",
      publico: "feminino",
      precoCentavos: 35000,
      descontoPercentual: 25,
      fotoFrenteChave: `lojas/${lojaDescontoOcultoId}/foto_frente/frente.jpg`,
      fotoLadoChave: `lojas/${lojaDescontoOcultoId}/foto_lado/lado.jpg`,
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

  describe("1. Isolamento de catalogo entre lojas", () => {
    it("catalogo da loja A traz so produtos de A e nao traz produtos de B", async () => {
      const catA = await obterCatalogoPorSlug(`${prefixo}-loja-a`);
      expect(catA).not.toBeNull();
      expect(catA!.loja.nome).toBe("Ótica A Alfa");
      expect(catA!.loja.slug).toBe(`${prefixo}-loja-a`);
      expect(catA!.produtos).toHaveLength(2);

      const idsA = catA!.produtos.map((p) => p.id);
      expect(idsA).toContain(prodA1Id);
      expect(idsA).toContain(prodA2Id);
      expect(idsA).not.toContain(prodB1Id);

      const catB = await obterCatalogoPorSlug(`${prefixo}-loja-b`);
      expect(catB).not.toBeNull();
      expect(catB!.loja.nome).toBe("Ótica B Beta");
      expect(catB!.produtos).toHaveLength(1);
      expect(catB!.produtos[0].id).toBe(prodB1Id);
    });

    it("catalogo traz produtos mais novos primeiro", async () => {
      const catA = await obterCatalogoPorSlug(`${prefixo}-loja-a`);
      expect(catA).not.toBeNull();
      expect(catA!.produtos[0].id).toBe(prodA2Id);
      expect(catA!.produtos[1].id).toBe(prodA1Id);
    });

    it("catalogo nao contem fotosExtras nos produtos para leveza", async () => {
      const catA = await obterCatalogoPorSlug(`${prefixo}-loja-a`);
      expect(catA).not.toBeNull();
      expect(catA!.produtos[0].fotosExtras).toBeUndefined();
      expect(catA!.produtos[1].fotosExtras).toBeUndefined();
    });
  });

  describe("2. Slugs inexistentes e bloqueados", () => {
    it("slug inexistente devolve null no catalogo e no produto", async () => {
      const cat = await obterCatalogoPorSlug(`nao-existe-${randomUUID()}`);
      expect(cat).toBeNull();

      const prod = await obterProdutoPublicoPorSlug(
        `nao-existe-${randomUUID()}`,
        prodA1Id,
      );
      expect(prod).toBeNull();
    });

    it("slug antigo bloqueado (apos trocarSlug) devolve null", async () => {
      const slugOrig = `${prefixo}-loja-troca-orig`;
      const slugNovo = `${prefixo}-loja-troca-novo`;

      // Troca o slug da loja
      await trocarSlug(`${donoUserPadrao}-troca`, lojaTrocaSlugId, slugNovo);

      // Slug antigo agora esta bloqueado por 30 dias -> deve devolver null
      const catAntigo = await obterCatalogoPorSlug(slugOrig);
      expect(catAntigo).toBeNull();

      const prodAntigo = await obterProdutoPublicoPorSlug(slugOrig, prodA1Id);
      expect(prodAntigo).toBeNull();

      // Novo slug funciona
      const catNovo = await obterCatalogoPorSlug(slugNovo);
      expect(catNovo).not.toBeNull();
      expect(catNovo!.loja.slug).toBe(slugNovo);
    });
  });

  describe("3. Loja sem produtos", () => {
    it("devolve objeto de catalogo com lista de produtos vazia", async () => {
      const cat = await obterCatalogoPorSlug(`${prefixo}-loja-vazia`);
      expect(cat).not.toBeNull();
      expect(cat!.produtos).toEqual([]);
      expect(cat!.loja.slug).toBe(`${prefixo}-loja-vazia`);
    });
  });

  describe("4. Regras de exibicao de preco e desconto (mostrarPreco e mostrarDesconto)", () => {
    it("preco oculto: produto no catalogo NAO possui as chaves precoCentavos nem descontoPercentual", async () => {
      const cat = await obterCatalogoPorSlug(`${prefixo}-loja-preco-oculto`);
      expect(cat).not.toBeNull();
      expect(cat!.produtos).toHaveLength(1);
      const prod = cat!.produtos[0];

      expect("precoCentavos" in prod).toBe(false);
      expect("descontoPercentual" in prod).toBe(false);
    });

    it("preco oculto: produto unico NAO possui as chaves precoCentavos nem descontoPercentual", async () => {
      const res = await obterProdutoPublicoPorSlug(
        `${prefixo}-loja-preco-oculto`,
        prodPrecoOcultoId,
      );
      expect(res).not.toBeNull();
      expect("precoCentavos" in res!.produto).toBe(false);
      expect("descontoPercentual" in res!.produto).toBe(false);
    });

    it("desconto oculto mas preco visivel: possui precoCentavos mas NAO possui descontoPercentual", async () => {
      const cat = await obterCatalogoPorSlug(`${prefixo}-loja-desconto-oculto`);
      expect(cat).not.toBeNull();
      const prodCat = cat!.produtos[0];

      expect("precoCentavos" in prodCat).toBe(true);
      expect(prodCat.precoCentavos).toBe(35000);
      expect("descontoPercentual" in prodCat).toBe(false);

      const res = await obterProdutoPublicoPorSlug(
        `${prefixo}-loja-desconto-oculto`,
        prodDescontoOcultoId,
      );
      expect(res).not.toBeNull();
      expect("precoCentavos" in res!.produto).toBe(true);
      expect(res!.produto.precoCentavos).toBe(35000);
      expect("descontoPercentual" in res!.produto).toBe(false);
    });

    it("ambos visiveis: possui precoCentavos e descontoPercentual", async () => {
      const cat = await obterCatalogoPorSlug(`${prefixo}-loja-a`);
      expect(cat).not.toBeNull();
      const prodCat = cat!.produtos.find((p) => p.id === prodA1Id)!;

      expect("precoCentavos" in prodCat).toBe(true);
      expect(prodCat.precoCentavos).toBe(59900);
      expect("descontoPercentual" in prodCat).toBe(true);
      expect(prodCat.descontoPercentual).toBe(10);

      const res = await obterProdutoPublicoPorSlug(
        `${prefixo}-loja-a`,
        prodA1Id,
      );
      expect(res).not.toBeNull();
      expect("precoCentavos" in res!.produto).toBe(true);
      expect(res!.produto.precoCentavos).toBe(59900);
      expect("descontoPercentual" in res!.produto).toBe(true);
      expect(res!.produto.descontoPercentual).toBe(10);
    });
  });

  describe("5. Seguranca e integridade do DTO", () => {
    it("DTO nao contem campos internos (dono_user_id, donoUserId, plano, email, loja_id, lojaId)", async () => {
      const cat = await obterCatalogoPorSlug(`${prefixo}-loja-a`);
      expect(cat).not.toBeNull();

      // Checa loja
      const loja = cat!.loja as unknown as Record<string, unknown>;
      expect("dono_user_id" in loja).toBe(false);
      expect("donoUserId" in loja).toBe(false);
      expect("plano" in loja).toBe(false);
      expect("email" in loja).toBe(false);
      expect("criada_em" in loja).toBe(false);
      expect("id" in loja).toBe(false);

      // Checa config
      const config = cat!.config as unknown as Record<string, unknown>;
      expect("loja_id" in config).toBe(false);
      expect("lojaId" in config).toBe(false);
      expect("dono_user_id" in config).toBe(false);

      // Checa produto do catalogo
      const prodCat = cat!.produtos[0] as unknown as Record<string, unknown>;
      expect("loja_id" in prodCat).toBe(false);
      expect("lojaId" in prodCat).toBe(false);
      expect("dono_user_id" in prodCat).toBe(false);
      expect("plano" in prodCat).toBe(false);
      expect("email" in prodCat).toBe(false);

      // Checa produto individual
      const res = await obterProdutoPublicoPorSlug(
        `${prefixo}-loja-a`,
        prodA1Id,
      );
      expect(res).not.toBeNull();
      const prodDetalhes = res!.produto as unknown as Record<string, unknown>;
      expect("loja_id" in prodDetalhes).toBe(false);
      expect("lojaId" in prodDetalhes).toBe(false);
      expect("dono_user_id" in prodDetalhes).toBe(false);
      expect("plano" in prodDetalhes).toBe(false);
    });

    it("whatsapp do DTO contem somente digitos", async () => {
      const cat = await obterCatalogoPorSlug(`${prefixo}-loja-a`);
      expect(cat).not.toBeNull();
      // Loja A cadastrada como "+55 (11) 98888-0001"
      expect(cat!.loja.whatsapp).toBe("5511988880001");
      expect(cat!.loja.whatsapp).toMatch(/^\d+$/);
    });
  });

  describe("6. obterProdutoPublicoPorSlug: isolamento e validacao de id", () => {
    it("produto de OUTRA loja devolve null", async () => {
      // prodB1Id pertence a loja B, consultando pelo slug da loja A deve devolver null
      const res = await obterProdutoPublicoPorSlug(
        `${prefixo}-loja-a`,
        prodB1Id,
      );
      expect(res).toBeNull();
    });

    it("id de produto invalido (nao uuid) devolve null sem lancar erro", async () => {
      const res1 = await obterProdutoPublicoPorSlug(
        `${prefixo}-loja-a`,
        "nao-e-uuid",
      );
      expect(res1).toBeNull();

      const res2 = await obterProdutoPublicoPorSlug(`${prefixo}-loja-a`, "");
      expect(res2).toBeNull();

      const res3 = await obterProdutoPublicoPorSlug(
        `${prefixo}-loja-a`,
        "12345",
      );
      expect(res3).toBeNull();

      const res4 = await obterProdutoPublicoPorSlug(
        `${prefixo}-loja-a`,
        "123e4567-e89b-12d3-a456-42661417400", // uuid truncado (invalido)
      );
      expect(res4).toBeNull();
    });

    it("fotos extras do produto sao retornadas e ordenadas por ordem crescente", async () => {
      const res = await obterProdutoPublicoPorSlug(
        `${prefixo}-loja-a`,
        prodA1Id,
      );
      expect(res).not.toBeNull();
      expect(res!.produto.fotosExtras).toBeDefined();
      expect(res!.produto.fotosExtras).toHaveLength(3);

      // Inseridas na ordem: 2, 0, 1 -> Devem retornar: 0, 1, 2
      expect(res!.produto.fotosExtras!.map((f) => f.ordem)).toEqual([0, 1, 2]);
      expect(res!.produto.fotosExtras![0].chave).toContain("extra0.jpg");
      expect(res!.produto.fotosExtras![1].chave).toContain("extra1.jpg");
      expect(res!.produto.fotosExtras![2].chave).toContain("extra2.jpg");
    });
  });

  describe("7. Defaults de configuracao quando nao ha linha cadastrada", () => {
    it("devolve valores padrao corretos quando configuracoes_loja nao possui registro", async () => {
      const cat = await obterCatalogoPorSlug(`${prefixo}-loja-sem-config`);
      expect(cat).not.toBeNull();
      expect(cat!.config).toEqual({
        corPrincipal: "#002BFD",
        layout: "classico",
        logoChave: null,
        mostrarPreco: true,
        mostrarDesconto: true,
        freteAtivo: false,
        freteTexto: null,
        freteRegiao: null,
        mensagemQueroEste: "Olá! Tenho interesse neste modelo.",
      });
    });
  });
});
