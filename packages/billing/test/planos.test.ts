import { describe, it, expect } from "vitest";
import {
  PLANOS,
  PACKS_CREDITOS,
  precoPack,
  LISTA_PACKS_CREDITOS,
  limiteArmacoes,
  precoAssinatura,
  resumoCobrancaConsolidada,
} from "../src/planos";

describe("Planos e Faturamento (@provotica/billing)", () => {
  it("tem o plano Vitrine mensal e anual, sem limite de armacoes e sem creditos inclusos", () => {
    expect(Object.keys(PLANOS).sort()).toEqual(["vitrine", "vitrine_anual"]);
    expect(PLANOS.vitrine.precoCentavos).toBe(12990);
    expect(PLANOS.vitrine_anual.precoCentavos).toBe(129900);
    for (const plano of Object.values(PLANOS)) {
      expect(plano.limiteArmacoes).toBeNull();
      expect(plano.creditosInclusos).toBe(0);
    }
  });

  it("cobra R$129,90 por loja e da 10% em todas a partir de 2 lojas", () => {
    expect(precoAssinatura({ planoId: "vitrine", lojas: 1 })).toBe(12990);
    expect(precoAssinatura({ planoId: "vitrine", lojas: 2 })).toBe(23382);
    expect(precoAssinatura({ planoId: "vitrine", lojas: 3 })).toBe(35073);
  });

  it("anual sai 12 pelo preco de 10 e soma com o desconto de varias lojas", () => {
    expect(precoAssinatura({ planoId: "vitrine_anual", lojas: 1 })).toBe(129900);
    expect(precoAssinatura({ planoId: "vitrine_anual", lojas: 2 })).toBe(233820);
  });

  it("deve conter os packs de creditos corretos em centavos inteiros", () => {
    // 1 R$9,90; 5 R$47,03; 10 R$89,10; 20 R$168,30; 50 R$396,00; 100 R$742,50
    expect(precoPack(1)).toBe(990);
    expect(precoPack(5)).toBe(4703);
    expect(precoPack(10)).toBe(8910);
    expect(precoPack(20)).toBe(16830);
    expect(precoPack(50)).toBe(39600);
    expect(precoPack(100)).toBe(74250);

    for (const [qtd, centavos] of Object.entries(PACKS_CREDITOS)) {
      expect(Number.isInteger(centavos)).toBe(true);
      expect(centavos).toBeGreaterThan(0);
    }
  });

  it("deve lancar erro ao buscar preco de pack inexistente", () => {
    expect(() => precoPack(999)).toThrowError(/nao encontrado/);
  });

  it("deve verificar a lista de packs estruturada", () => {
    expect(LISTA_PACKS_CREDITOS.length).toBe(6);
    expect(LISTA_PACKS_CREDITOS[0]).toEqual({ quantidade: 1, precoCentavos: 990 });
    expect(LISTA_PACKS_CREDITOS[5]).toEqual({ quantidade: 100, precoCentavos: 74250 });
  });

  it("nenhum plano limita armacoes", () => {
    expect(limiteArmacoes("vitrine")).toBeNull();
    expect(limiteArmacoes("vitrine_anual")).toBeNull();
  });

  it("deve lancar erro para plano desconhecido", () => {
    expect(() => limiteArmacoes("invalido")).toThrowError(/desconhecido/);
    expect(() => limiteArmacoes("")).toThrowError(/desconhecido/);
  });

  describe("resumoCobrancaConsolidada (multi-loja com 10% de desconto)", () => {
    it("nao aplica desconto quando o Lojista tem apenas 1 Loja ativa", () => {
      const resumo = resumoCobrancaConsolidada({ planoId: "vitrine", lojasAtivas: 1 });
      expect(resumo).toEqual({
        planoId: "vitrine",
        lojasAtivas: 1,
        descontoAplicado: false,
        percentualDesconto: 0,
        precoUnitarioSemDescontoCentavos: 12990,
        precoUnitarioComDescontoCentavos: 12990,
        totalSemDescontoCentavos: 12990,
        totalCentavos: 12990,
        economiaCentavos: 0,
        simulacaoDuasLojasMensalCentavos: 23382,
        simulacaoDuasLojasAnualCentavos: 233820,
      });
    });

    it("aplica 10% de desconto em todas as Lojas a partir da 2a unidade (mensal)", () => {
      const duas = resumoCobrancaConsolidada({ planoId: "vitrine", lojasAtivas: 2 });
      expect(duas.descontoAplicado).toBe(true);
      expect(duas.percentualDesconto).toBe(10);
      expect(duas.precoUnitarioSemDescontoCentavos).toBe(12990);
      expect(duas.precoUnitarioComDescontoCentavos).toBe(11691);
      expect(duas.totalSemDescontoCentavos).toBe(25980);
      expect(duas.totalCentavos).toBe(23382);
      expect(duas.economiaCentavos).toBe(2598);

      const tres = resumoCobrancaConsolidada({ planoId: "vitrine", lojasAtivas: 3 });
      expect(tres.descontoAplicado).toBe(true);
      expect(tres.totalSemDescontoCentavos).toBe(38970);
      expect(tres.totalCentavos).toBe(35073);
      expect(tres.economiaCentavos).toBe(3897);
    });

    it("aplica 10% de desconto em todas as Lojas a partir da 2a unidade (anual)", () => {
      const duasAnual = resumoCobrancaConsolidada({ planoId: "vitrine_anual", lojasAtivas: 2 });
      expect(duasAnual.descontoAplicado).toBe(true);
      expect(duasAnual.percentualDesconto).toBe(10);
      expect(duasAnual.precoUnitarioSemDescontoCentavos).toBe(129900);
      expect(duasAnual.precoUnitarioComDescontoCentavos).toBe(116910);
      expect(duasAnual.totalSemDescontoCentavos).toBe(259800);
      expect(duasAnual.totalCentavos).toBe(233820);
      expect(duasAnual.economiaCentavos).toBe(25980);
    });

    it("rejeita quantidade invalida de Lojas ou plano desconhecido", () => {
      expect(() => resumoCobrancaConsolidada({ planoId: "vitrine", lojasAtivas: 0 })).toThrow();
      expect(() => resumoCobrancaConsolidada({ planoId: "vitrine", lojasAtivas: -1 })).toThrow();
      expect(() => resumoCobrancaConsolidada({ planoId: "invalido", lojasAtivas: 2 })).toThrow();
    });
  });
});
