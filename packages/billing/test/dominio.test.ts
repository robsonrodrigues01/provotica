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
    it("deve conter o texto exato estipulado no briefing", () => {
      const textoEsperado =
        "Reembolso integral em até 7 dias corridos após a primeira cobrança, desde que nenhum crédito de 3D tenha sido gerado. Depois disso não há reembolso, e o cancelamento vale a partir do próximo ciclo. O pedido é analisado manualmente pela equipe.";
      expect(TEXTO_POLITICA_REEMBOLSO).toBe(textoEsperado);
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
        creditosConsumidos: 0,
      });
      expect(res.elegivel).toBe(true);
      expect(res.motivo).toBeUndefined();
    });

    it("deve rejeitar reembolso aos 7 dias + 1 segundo do pagamento", () => {
      const agora7DiasMaisUmSegundo = new Date(pagaEm.getTime() + SETE_DIAS_MS + 1000);
      const res = elegivelReembolso({
        primeiraCobrancaPagaEm: pagaEm,
        agora: agora7DiasMaisUmSegundo,
        creditosConsumidos: 0,
      });
      expect(res.elegivel).toBe(false);
      expect(res.motivo).toBe("Prazo de 7 dias para reembolso expirado.");
    });

    it("deve rejeitar reembolso se qualquer credito de 3D foi consumido", () => {
      const res = elegivelReembolso({
        primeiraCobrancaPagaEm: pagaEm,
        agora: new Date(pagaEm.getTime() + 1000),
        creditosConsumidos: 1,
      });
      expect(res.elegivel).toBe(false);
      expect(res.motivo).toBe("Já foram consumidos créditos de 3D.");
    });

    it("deve rejeitar reembolso se nenhuma cobranca foi paga ainda", () => {
      const res = elegivelReembolso({
        primeiraCobrancaPagaEm: null,
        agora: new Date(),
        creditosConsumidos: 0,
      });
      expect(res.elegivel).toBe(false);
      expect(res.motivo).toBe("Nenhuma cobrança foi paga ainda.");
    });
  });

  describe("validarTrocaDePlano", () => {
    it("deve rejeitar troca para o mesmo plano", () => {
      const res = validarTrocaDePlano({
        planoAtual: "essencial",
        planoNovo: "essencial",
        produtosDaLoja: 10,
      });
      expect(res.ok).toBe(false);
      expect(res.motivo).toBe("O plano selecionado é o mesmo plano atual.");
    });

    it("deve rejeitar troca para plano invalido", () => {
      const res = validarTrocaDePlano({
        planoAtual: "essencial",
        planoNovo: "desconhecido",
        produtosDaLoja: 5,
      });
      expect(res.ok).toBe(false);
      expect(res.motivo).toBe("Plano informado é inválido.");
    });

    it("deve permitir upgrade para plano com maior capacidade", () => {
      const res = validarTrocaDePlano({
        planoAtual: "essencial",
        planoNovo: "profissional",
        produtosDaLoja: 20,
      });
      expect(res.ok).toBe(true);
      expect(res.motivo).toBeUndefined();
    });

    it("deve permitir upgrade para plano ilimitado", () => {
      const res = validarTrocaDePlano({
        planoAtual: "rede",
        planoNovo: "ilimitado",
        produtosDaLoja: 150,
      });
      expect(res.ok).toBe(true);
    });

    it("deve bloquear downgrade se a quantidade de armacoes da loja exceder o limite do novo plano", () => {
      const res = validarTrocaDePlano({
        planoAtual: "profissional",
        planoNovo: "essencial",
        produtosDaLoja: 25,
      });
      expect(res.ok).toBe(false);
      expect(res.motivo).toBe(
        "Você tem 25 armações e o plano Essencial permite 20. Remova armações antes de trocar."
      );
    });

    it("deve permitir downgrade se a quantidade de armacoes da loja couber no limite do novo plano", () => {
      const res = validarTrocaDePlano({
        planoAtual: "profissional",
        planoNovo: "essencial",
        produtosDaLoja: 18,
      });
      expect(res.ok).toBe(true);
    });

    it("deve bloquear downgrade de ilimitado para rede se armacoes excederem 150", () => {
      const res = validarTrocaDePlano({
        planoAtual: "ilimitado",
        planoNovo: "rede",
        produtosDaLoja: 151,
      });
      expect(res.ok).toBe(false);
      expect(res.motivo).toBe(
        "Você tem 151 armações e o plano Rede permite 150. Remova armações antes de trocar."
      );
    });
  });

  describe("decidirDebito", () => {
    it("deve debitar primeiro do plano quando o saldo do plano for suficiente", () => {
      const saldo: SaldoCreditos = { plano: 10, pack: 5, total: 15 };
      const res = decidirDebito(saldo, 4);
      expect(res).toEqual({
        usadosPlano: 4,
        usadosPack: 0,
      });
    });

    it("deve debitar todo o plano e o restante do pack quando o plano nao cobrir tudo", () => {
      const saldo: SaldoCreditos = { plano: 5, pack: 10, total: 15 };
      const res = decidirDebito(saldo, 8);
      expect(res).toEqual({
        usadosPlano: 5,
        usadosPack: 3,
      });
    });

    it("deve debitar somente do pack se o saldo do plano for zero", () => {
      const saldo: SaldoCreditos = { plano: 0, pack: 6, total: 6 };
      const res = decidirDebito(saldo, 2);
      expect(res).toEqual({
        usadosPlano: 0,
        usadosPack: 2,
      });
    });

    it("deve lancar erro 'saldo_insuficiente' quando o saldo total for menor que a quantidade", () => {
      const saldo: SaldoCreditos = { plano: 2, pack: 1, total: 3 };
      expect(() => decidirDebito(saldo, 4)).toThrowError("saldo_insuficiente");
    });

    it("deve lancar erro para quantidade menor ou igual a zero", () => {
      const saldo: SaldoCreditos = { plano: 5, pack: 5, total: 10 };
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
