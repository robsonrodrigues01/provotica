import { describe, it, expect } from "vitest";
import { PLANOS, PACKS_CREDITOS, precoPack, LISTA_PACKS_CREDITOS, limiteArmacoes } from "../src/planos.js";

describe("Planos e Faturamento (@provotica/billing)", () => {
  it("deve conter todos os planos com valores em centavos inteiros e regras corretas", () => {
    // Essencial R$199, ate 20 armacoes, 20 creditos
    expect(PLANOS.essencial).toBeDefined();
    expect(PLANOS.essencial.precoCentavos).toBe(19900);
    expect(PLANOS.essencial.limiteArmacoes).toBe(20);
    expect(PLANOS.essencial.creditosMensais).toBe(20);
    expect(Number.isInteger(PLANOS.essencial.precoCentavos)).toBe(true);

    // Profissional R$299, 60, 60
    expect(PLANOS.profissional).toBeDefined();
    expect(PLANOS.profissional.precoCentavos).toBe(29900);
    expect(PLANOS.profissional.limiteArmacoes).toBe(60);
    expect(PLANOS.profissional.creditosMensais).toBe(60);
    expect(Number.isInteger(PLANOS.profissional.precoCentavos)).toBe(true);

    // Rede R$499, 150, 150, varias lojas
    expect(PLANOS.rede).toBeDefined();
    expect(PLANOS.rede.precoCentavos).toBe(49900);
    expect(PLANOS.rede.limiteArmacoes).toBe(150);
    expect(PLANOS.rede.creditosMensais).toBe(150);
    expect(PLANOS.rede.permiteVariasLojas).toBe(true);
    expect(Number.isInteger(PLANOS.rede.precoCentavos)).toBe(true);

    // Ilimitado R$799, sem limite, creditos null = a definir
    expect(PLANOS.ilimitado).toBeDefined();
    expect(PLANOS.ilimitado.precoCentavos).toBe(79900);
    expect(PLANOS.ilimitado.limiteArmacoes).toBeNull();
    expect(PLANOS.ilimitado.creditosMensais).toBeNull();
    expect(Number.isInteger(PLANOS.ilimitado.precoCentavos)).toBe(true);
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

  it("deve retornar o limite de armacoes correto para cada plano", () => {
    expect(limiteArmacoes("essencial")).toBe(20);
    expect(limiteArmacoes("profissional")).toBe(60);
    expect(limiteArmacoes("rede")).toBe(150);
    expect(limiteArmacoes("ilimitado")).toBeNull();
  });

  it("deve lancar erro para plano desconhecido", () => {
    expect(() => limiteArmacoes("invalido")).toThrowError(/desconhecido/);
    expect(() => limiteArmacoes("")).toThrowError(/desconhecido/);
  });
});

