import { describe, it, expect } from "vitest";
import {
  PLANOS,
  PACKS_CREDITOS,
  precoPack,
  LISTA_PACKS_CREDITOS,
  limiteArmacoes,
  precoAssinatura,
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
});
