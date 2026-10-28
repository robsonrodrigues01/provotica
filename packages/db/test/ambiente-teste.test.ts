import { describe, it, expect } from "vitest";
import { garantirBancoDeTeste } from "../src/ambiente-teste";

describe("garantirBancoDeTeste", () => {
  it("recusa conexao com a branch de producao do Neon", () => {
    expect(() =>
      garantirBancoDeTeste({
        DATABASE_URL: "postgresql://dono:x@ep-misty-king-b5x8g5tu-pooler.c-7.us-east-2.aws.neon.tech/neondb",
      }),
    ).toThrow(/producao/);
  });

  it("recusa mesmo quando so a conexao do app aponta para producao", () => {
    expect(() =>
      garantirBancoDeTeste({
        DATABASE_URL: "postgresql://dono:x@ep-solitary-unit-b5dot6mr.neon.tech/neondb",
        DATABASE_URL_APP: "postgresql://app:x@ep-misty-king-b5x8g5tu.neon.tech/neondb",
      }),
    ).toThrow(/producao/);
  });

  it("aceita a branch de desenvolvimento", () => {
    expect(() =>
      garantirBancoDeTeste({
        DATABASE_URL: "postgresql://dono:x@ep-solitary-unit-b5dot6mr-pooler.neon.tech/neondb",
        DATABASE_URL_APP: "postgresql://app:x@ep-solitary-unit-b5dot6mr-pooler.neon.tech/neondb",
      }),
    ).not.toThrow();
  });
});
