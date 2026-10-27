import { describe, it, expect } from "vitest";
import {
  acessoDaAssinatura,
  proximoPeriodo,
  dataGerarPix,
  elegivelReembolso,
  validarTrocaDePlano,
  decidirDebito,
  formatarValorReais,
  TEXTO_POLITICA_REEMBOLSO,
} from "../src/dominio";
import type { Assinatura, SaldoCreditos } from "../src/tipos";

describe("Domínio de Cobrança (@provotica/billing)", () => {
  describe("TEXTO_POLITICA_REEMBOLSO", () => {
    it("deixa claro que os creditos de boas-vindas nao contam para o reembolso", () => {
      expect(TEXTO_POLITICA_REEMBOLSO).toContain("7 dias corridos");
      expect(TEXTO_POLITICA_REEMBOLSO).toContain("crédito comprado");
      expect(TEXTO_POLITICA_REEMBOLSO).toContain("boas-vindas não contam");
    });
  });

  describe("acessoDaAssinatura", () => {
    it("deve retornar 'aguardando_pagamento' para assinatura nula", () => {
      expect(acessoDaAssinatura(null)).toBe("aguardando_pagamento");
    });

    it("deve retornar 'aguardando_pagamento' quando o status for aguardando_pagamento", () => {
      const assinatura: Assinatura = {
        id: "ass-1",
        lojaId: "loja-1",
        planoId: "essencial",
        formaPagamento: "pix",
        status: "aguardando_pagamento",
      };
      expect(acessoDaAssinatura(assinatura)).toBe("aguardando_pagamento");
    });

    it("deve retornar 'fora_do_ar' quando o status for cancelada", () => {
      const assinatura: Assinatura = {
        id: "ass-2",
        lojaId: "loja-1",
        planoId: "essencial",
        formaPagamento: "cartao",
        status: "cancelada",
      };
      expect(acessoDaAssinatura(assinatura)).toBe("fora_do_ar");
    });

    it("deve retornar 'liberado' quando o status for ativa", () => {
      const assinatura: Assinatura = {
        id: "ass-3",
        lojaId: "loja-1",
        planoId: "profissional",
        formaPagamento: "cartao",
        status: "ativa",
        periodoFim: new Date("2026-06-01T00:00:00Z"),
      };
      expect(acessoDaAssinatura(assinatura, new Date("2026-05-15T00:00:00Z"))).toBe("liberado");
    });

    describe("em_atraso e bordas de foraDoArEm", () => {
      const foraDoArEm = new Date("2026-05-10T12:00:00.000Z");
      const baseAssinatura: Assinatura = {
        id: "ass-atraso",
        lojaId: "loja-1",
        planoId: "essencial",
        formaPagamento: "pix",
        status: "em_atraso",
        foraDoArEm,
      };

      it("deve retornar 'painel_bloqueado' exatamente um segundo antes de foraDoArEm", () => {
        const umSegundoAntes = new Date(foraDoArEm.getTime() - 1000);
        expect(acessoDaAssinatura(baseAssinatura, umSegundoAntes)).toBe("painel_bloqueado");
      });

      it("deve retornar 'fora_do_ar' exatamente no instante de foraDoArEm", () => {
        expect(acessoDaAssinatura(baseAssinatura, foraDoArEm)).toBe("fora_do_ar");
      });

      it("deve retornar 'fora_do_ar' exatamente um segundo depois de foraDoArEm", () => {
        const umSegundoDepois = new Date(foraDoArEm.getTime() + 1000);
        expect(acessoDaAssinatura(baseAssinatura, umSegundoDepois)).toBe("fora_do_ar");
      });

      it("deve retornar 'painel_bloqueado' se foraDoArEm ainda nao foi definido", () => {
        const semForaDoAr: Assinatura = {
          ...baseAssinatura,
          foraDoArEm: null,
        };
        expect(acessoDaAssinatura(semForaDoAr, new Date())).toBe("painel_bloqueado");
      });
    });

    describe("cancelamento_agendado e bordas de periodoFim", () => {
      const periodoFim = new Date("2026-05-31T23:59:59.000Z");
      const baseAssinatura: Assinatura = {
        id: "ass-canc",
        lojaId: "loja-1",
        planoId: "rede",
        formaPagamento: "cartao",
        status: "cancelamento_agendado",
        periodoFim,
      };

      it("deve retornar 'liberado' durante o ciclo antes do ultimo dia", () => {
        const noMeio = new Date("2026-05-15T00:00:00.000Z");
        expect(acessoDaAssinatura(baseAssinatura, noMeio)).toBe("liberado");
      });

      it("deve retornar 'liberado' exatamente no instante de periodoFim (ultimo segundo do ciclo)", () => {
        expect(acessoDaAssinatura(baseAssinatura, periodoFim)).toBe("liberado");
      });

      it("deve retornar 'fora_do_ar' exatamente um segundo depois de periodoFim", () => {
        const umSegundoDepois = new Date(periodoFim.getTime() + 1000);
        expect(acessoDaAssinatura(baseAssinatura, umSegundoDepois)).toBe("fora_do_ar");
      });
    });
  });

  describe("proximoPeriodo e clamp de meses", () => {
    it("deve clampar 31 de janeiro para 28 de fevereiro em ano nao bissexto (2026)", () => {
      const inicio = new Date("2026-01-31T15:30:00.000Z");
      const proximo = proximoPeriodo(inicio);
      expect(proximo.toISOString()).toBe("2026-02-28T15:30:00.000Z");
    });

    it("deve clampar 31 de janeiro para 29 de fevereiro em ano bissexto (2028)", () => {
      const inicio = new Date("2028-01-31T10:00:00.000Z");
      const proximo = proximoPeriodo(inicio);
      expect(proximo.toISOString()).toBe("2028-02-29T10:00:00.000Z");
    });

    it("deve clampar 31 de marco para 30 de abril", () => {
      const inicio = new Date("2026-03-31T12:00:00.000Z");
      const proximo = proximoPeriodo(inicio);
      expect(proximo.toISOString()).toBe("2026-04-30T12:00:00.000Z");
    });

    it("deve preservar o diaAncora original apos mes com clamp", () => {
      // Comecou em 31/01 -> clamped para 28/02 em 2026
      const fev28 = new Date("2026-02-28T15:00:00.000Z");
      // Ao calcular o proximo periodo com diaAncora = 31, deve voltar para 31 de marco
      const marco31 = proximoPeriodo(fev28, "cartao", 31);
      expect(marco31.toISOString()).toBe("2026-03-31T15:00:00.000Z");

      // E de 31 de marco para abril com diaAncora = 31 deve clampar em 30 de abril
      const abril30 = proximoPeriodo(marco31, "cartao", 31);
      expect(abril30.toISOString()).toBe("2026-04-30T15:00:00.000Z");

      // E de 30 de abril com diaAncora = 31 deve voltar para 31 de maio
      const maio31 = proximoPeriodo(abril30, "cartao", 31);
      expect(maio31.toISOString()).toBe("2026-05-31T15:00:00.000Z");
    });

    it("deve virar o ano corretamente de dezembro para janeiro", () => {
      const inicio = new Date("2026-12-15T08:00:00.000Z");
      const proximo = proximoPeriodo(inicio);
      expect(proximo.toISOString()).toBe("2027-01-15T08:00:00.000Z");
    });

    it("deve aceitar string ISO como parametro de inicio", () => {
      const proximo = proximoPeriodo("2026-07-10T14:00:00.000Z");
      expect(proximo.toISOString()).toBe("2026-08-10T14:00:00.000Z");
    });
  });

  describe("dataGerarPix", () => {
    it("deve retornar exatamente 5 dias antes de periodoFim", () => {
      const fim = new Date("2026-05-10T12:00:00.000Z");
      const gerar = dataGerarPix(fim);
      expect(gerar.toISOString()).toBe("2026-05-05T12:00:00.000Z");
    });

    it("deve aceitar string ISO para periodoFim", () => {
      const gerar = dataGerarPix("2026-06-01T00:00:00.000Z");
      expect(gerar.toISOString()).toBe("2026-05-27T00:00:00.000Z");
    });
  });

  describe("elegivelReembolso", () => {
    const pagaEm = new Date("2026-05-01T10:00:00.000Z");
    const SETE_DIAS_MS = 7 * 24 * 60 * 60 * 1000;

    it("deve permitir reembolso exatamente aos 7 dias exatos do pagamento com 0 creditos consumidos", () => {
      const agoraExato7Dias = new Date(pagaEm.getTime() + SETE_DIAS_MS);
      const res = elegivelReembolso({
        primeiraCobrancaPagaEm: pagaEm,
        agora: agoraExato7Dias,
        creditosCompradosConsumidos: 0,
      });
      expect(res.elegivel).toBe(true);
      expect(res.motivo).toBeUndefined();
    });

    it("deve rejeitar reembolso aos 7 dias + 1 segundo do pagamento", () => {
      const agora7DiasMaisUmSegundo = new Date(pagaEm.getTime() + SETE_DIAS_MS + 1000);
      const res = elegivelReembolso({
        primeiraCobrancaPagaEm: pagaEm,
        agora: agora7DiasMaisUmSegundo,
        creditosCompradosConsumidos: 0,
      });
      expect(res.elegivel).toBe(false);
      expect(res.motivo).toBe("Prazo de 7 dias para reembolso expirado.");
    });

    it("deve rejeitar reembolso se algum credito comprado foi usado", () => {
      const res = elegivelReembolso({
        primeiraCobrancaPagaEm: pagaEm,
        agora: new Date(pagaEm.getTime() + 1000),
        creditosCompradosConsumidos: 1,
      });
      expect(res.elegivel).toBe(false);
      expect(res.motivo).toBe("Já foi usado crédito comprado para gerar 3D.");
    });

    it("deve rejeitar reembolso se nenhuma cobranca foi paga ainda", () => {
      const res = elegivelReembolso({
        primeiraCobrancaPagaEm: null,
        agora: new Date(),
        creditosCompradosConsumidos: 0,
      });
      expect(res.elegivel).toBe(false);
      expect(res.motivo).toBe("Nenhuma cobrança foi paga ainda.");
    });
  });

  describe("validarTrocaDePlano", () => {
    it("deve rejeitar troca para o mesmo plano", () => {
      const res = validarTrocaDePlano({
        planoAtual: "vitrine",
        planoNovo: "vitrine",
        produtosDaLoja: 10,
      });
      expect(res.ok).toBe(false);
      expect(res.motivo).toMatch(/mesmo plano/);
    });

    it("deve rejeitar plano desconhecido", () => {
      const res = validarTrocaDePlano({
        planoAtual: "vitrine",
        planoNovo: "essencial",
        produtosDaLoja: 5,
      });
      expect(res.ok).toBe(false);
      expect(res.motivo).toMatch(/inválido/);
    });

    it("troca entre mensal e anual vale com qualquer quantidade de armacoes", () => {
      expect(
        validarTrocaDePlano({ planoAtual: "vitrine", planoNovo: "vitrine_anual", produtosDaLoja: 5000 }).ok
      ).toBe(true);
      expect(
        validarTrocaDePlano({ planoAtual: "vitrine_anual", planoNovo: "vitrine", produtosDaLoja: 5000 }).ok
      ).toBe(true);
    });
  });

  describe("decidirDebito", () => {
    it("deve debitar primeiro das boas-vindas quando elas bastam", () => {
      const saldo: SaldoCreditos = { boasVindas: 10, pack: 5, total: 15 };
      const res = decidirDebito(saldo, 4);
      expect(res).toEqual({
        usadosBoasVindas: 4,
        usadosPack: 0,
      });
    });

    it("deve usar todas as boas-vindas e o restante dos comprados", () => {
      const saldo: SaldoCreditos = { boasVindas: 5, pack: 10, total: 15 };
      const res = decidirDebito(saldo, 8);
      expect(res).toEqual({
        usadosBoasVindas: 5,
        usadosPack: 3,
      });
    });

    it("deve debitar so dos comprados sem boas-vindas", () => {
      const saldo: SaldoCreditos = { boasVindas: 0, pack: 6, total: 6 };
      const res = decidirDebito(saldo, 2);
      expect(res).toEqual({
        usadosBoasVindas: 0,
        usadosPack: 2,
      });
    });

    it("deve lancar erro 'saldo_insuficiente' quando o saldo total for menor que a quantidade", () => {
      const saldo: SaldoCreditos = { boasVindas: 2, pack: 1, total: 3 };
      expect(() => decidirDebito(saldo, 4)).toThrowError("saldo_insuficiente");
    });

    it("deve lancar erro para quantidade menor ou igual a zero", () => {
      const saldo: SaldoCreditos = { boasVindas: 5, pack: 5, total: 10 };
      expect(() => decidirDebito(saldo, 0)).toThrowError(/maior que zero/);
      expect(() => decidirDebito(saldo, -1)).toThrowError(/maior que zero/);
    });
  });

  describe("formatarValorReais", () => {
    it("deve formatar valores em centavos com e sem simbolo usando @provotica/shared", () => {
      expect(formatarValorReais(19900, true)).toBe("R$ 199,00");
      expect(formatarValorReais(19900, false)).toBe("199,00");
      expect(formatarValorReais(990)).toBe("R$ 9,90");
      expect(formatarValorReais(0)).toBe("R$ 0,00");
    });
  });
});
