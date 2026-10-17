import { describe, it, expect } from "vitest";
import { chaveParaLoja, chavePertenceALoja } from "../src/chaves.js";

describe("chaves de armazenamento", () => {
  const lojaId = "11111111-2222-3333-4444-555555555555";

  it("gera chave no formato correto com prefixo da loja e extensao", () => {
    const chave1 = chaveParaLoja(lojaId, "foto_frente", "jpg");
    expect(chave1).toMatch(
      /^lojas\/11111111-2222-3333-4444-555555555555\/foto_frente\/[0-9a-f-]+\.jpg$/,
    );
    expect(chavePertenceALoja(chave1, lojaId)).toBe(true);

    const chave2 = chaveParaLoja(lojaId, "glb", ".glb");
    expect(chave2).toMatch(
      /^lojas\/11111111-2222-3333-4444-555555555555\/glb\/[0-9a-f-]+\.glb$/,
    );
    expect(chavePertenceALoja(chave2, lojaId)).toBe(true);
  });

  it("reconhece chave valida pertencente a loja", () => {
    const chave = `lojas/${lojaId}/foto_lado/abc-123.png`;
    expect(chavePertenceALoja(chave, lojaId)).toBe(true);
  });

  it("rejeita chave de outra loja", () => {
    const outraLoja = "99999999-8888-7777-6666-555555555555";
    const chave = `lojas/${outraLoja}/foto_frente/teste.jpg`;
    expect(chavePertenceALoja(chave, lojaId)).toBe(false);
  });

  it("rejeita chave vazia", () => {
    expect(chavePertenceALoja("", lojaId)).toBe(false);
    expect(chavePertenceALoja("   ", lojaId)).toBe(false);
  });

  it("rejeita sequencia de pontos para navegacao relativa (..)", () => {
    expect(chavePertenceALoja(`lojas/${lojaId}/../malicioso.txt`, lojaId)).toBe(
      false,
    );
    expect(chavePertenceALoja(`../lojas/${lojaId}/arquivo.png`, lojaId)).toBe(
      false,
    );
  });

  it("rejeita barras duplas (//)", () => {
    expect(chavePertenceALoja(`lojas/${lojaId}//foto.jpg`, lojaId)).toBe(false);
    expect(chavePertenceALoja(`//lojas/${lojaId}/foto.jpg`, lojaId)).toBe(false);
  });

  it("rejeita barras invertidas (\\)", () => {
    expect(chavePertenceALoja(`lojas\\${lojaId}\\foto.jpg`, lojaId)).toBe(
      false,
    );
    expect(chavePertenceALoja(`lojas/${lojaId}/foto\\teste.jpg`, lojaId)).toBe(
      false,
    );
  });

  it("rejeita chave que contenha apenas o prefixo sem identificador", () => {
    expect(chavePertenceALoja(`lojas/${lojaId}/`, lojaId)).toBe(false);
    expect(chavePertenceALoja(`lojas/${lojaId}`, lojaId)).toBe(false);
  });
});
