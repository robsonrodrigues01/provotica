/**
 * Testes unitarios do helper reintentarConexao e ehErroConexao (sem banco).
 */

import { describe, it, expect, vi } from "vitest";
import { reintentarConexao, ehErroConexao } from "../src/index";

describe("reintentarConexao e ehErroConexao (sem banco)", () => {
  it("funcao que falha 2 vezes com erro de conexao e passa na 3ª: repete e retorna sucesso", async () => {
    let chamadas = 0;
    const fnFalsa = vi.fn(async () => {
      chamadas++;
      if (chamadas < 3) {
        const err = new Error("connect ETIMEDOUT 3.18.239.121:5432");
        (err as unknown as Record<string, unknown>).code = "ETIMEDOUT";
        throw err;
      }
      return "sucesso_ok";
    });

    const resultado = await reintentarConexao(fnFalsa, 3, 10);
    expect(resultado).toBe("sucesso_ok");
    expect(fnFalsa).toHaveBeenCalledTimes(3);
  });

  it("erro de SQL nao repete: falha imediatamente na primeira tentativa", async () => {
    const fnFalsa = vi.fn(async () => {
      const err = new Error("duplicate key value violates unique constraint");
      (err as unknown as Record<string, unknown>).code = "23505";
      throw err;
    });

    await expect(reintentarConexao(fnFalsa, 3, 10)).rejects.toThrow(
      "duplicate key value",
    );
    expect(fnFalsa).toHaveBeenCalledTimes(1);
  });

  it("erro de negocio P0001 nao repete: chamado apenas 1 vez", async () => {
    const fnFalsa = vi.fn(async () => {
      const err = new Error("limite_do_plano");
      (err as unknown as Record<string, unknown>).code = "P0001";
      throw err;
    });

    await expect(reintentarConexao(fnFalsa, 3, 10)).rejects.toThrow(
      "limite_do_plano",
    );
    expect(fnFalsa).toHaveBeenCalledTimes(1);
  });

  it("esgota 3 tentativas de conexao e relanca o erro original", async () => {
    const erroConexao = new Error("connect EHOSTUNREACH");
    (erroConexao as unknown as Record<string, unknown>).code = "EHOSTUNREACH";

    const fnFalsa = vi.fn(async () => {
      throw erroConexao;
    });

    await expect(reintentarConexao(fnFalsa, 3, 10)).rejects.toThrow(
      "connect EHOSTUNREACH",
    );
    expect(fnFalsa).toHaveBeenCalledTimes(3);
  });

  describe("ehErroConexao", () => {
    it("identifica codigos de erro de conexao", () => {
      expect(ehErroConexao({ code: "ETIMEDOUT" })).toBe(true);
      expect(ehErroConexao({ code: "CONNECT_TIMEOUT" })).toBe(true);
      expect(ehErroConexao({ code: "ECONNRESET" })).toBe(true);
      expect(ehErroConexao({ code: "EHOSTUNREACH" })).toBe(true);
      expect(ehErroConexao({ code: "ECONNREFUSED" })).toBe(true);
      expect(ehErroConexao({ message: "Error: connect ETIMEDOUT" })).toBe(true);
      expect(ehErroConexao({ message: "connect EHOSTUNREACH 2600:1f16" })).toBe(true);
    });

    it("rejeita erros de SQL e negocio", () => {
      expect(ehErroConexao({ code: "23505" })).toBe(false);
      expect(ehErroConexao({ code: "23514" })).toBe(false);
      expect(ehErroConexao({ code: "P0001", message: "limite_do_plano" })).toBe(false);
      expect(ehErroConexao({ code: "42P01", message: "relation does not exist" })).toBe(false);
      expect(ehErroConexao(null)).toBe(false);
      expect(ehErroConexao("erro string")).toBe(false);
    });
  });
});
