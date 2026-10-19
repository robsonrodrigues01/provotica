import { describe, it, expect } from "vitest";
import { criarDependenciasPadrao } from "../src/servicos/deps";
import { GatewaySimulado } from "../src/gateway/simulado";
import { GatewayAbacatePay } from "../src/gateway/abacatepay";
import type { RepositorioBilling } from "../src/servicos/deps";

const repo = {} as RepositorioBilling;

describe("gateway simulado nunca roda em producao", () => {
  it("producao sem ABACATEPAY_API_KEY falha com erro claro", () => {
    expect(() =>
      criarDependenciasPadrao({ NODE_ENV: "production" }, repo)
    ).toThrow(/ABACATEPAY_API_KEY/);
  });

  it("producao com BILLING_GATEWAY=simulado falha, mesmo com chave", () => {
    expect(() =>
      criarDependenciasPadrao(
        { NODE_ENV: "production", BILLING_GATEWAY: "simulado", ABACATEPAY_API_KEY: "abc_dev_x" },
        repo
      )
    ).toThrow(/simulado/);
  });

  it("producao com chave usa o AbacatePay", () => {
    const deps = criarDependenciasPadrao(
      { NODE_ENV: "production", ABACATEPAY_API_KEY: "abc_dev_chave" },
      repo
    );
    expect(deps.gateway).toBeInstanceOf(GatewayAbacatePay);
  });

  it("desenvolvimento sem chave continua usando o simulado", () => {
    const deps = criarDependenciasPadrao({ NODE_ENV: "development" }, repo);
    expect(deps.gateway).toBeInstanceOf(GatewaySimulado);
  });

  it("teste (sem NODE_ENV) com BILLING_GATEWAY=simulado usa o simulado", () => {
    const deps = criarDependenciasPadrao({ BILLING_GATEWAY: "simulado" }, repo);
    expect(deps.gateway).toBeInstanceOf(GatewaySimulado);
  });
});
