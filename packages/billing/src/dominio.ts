import { formatarReais } from "@provotica/shared";
import { PLANOS, limiteArmacoes } from "./planos";
import type {
  AcessoLoja,
  Assinatura,
  PlanoId,
  SaldoCreditos,
} from "./tipos";

export const TEXTO_POLITICA_REEMBOLSO =
  "Reembolso integral em até 7 dias corridos após a primeira cobrança, desde que nenhum crédito comprado tenha sido usado para gerar 3D (os créditos de boas-vindas não contam). Depois disso não há reembolso, e o cancelamento vale a partir do próximo ciclo. O pedido é analisado manualmente pela equipe.";

export function acessoDaAssinatura(
  assinatura: Assinatura | null,
  agora: Date = new Date()
): AcessoLoja {
  if (!assinatura) {
    return "aguardando_pagamento";
  }

  switch (assinatura.status) {
    case "aguardando_pagamento":
      return "aguardando_pagamento";

    case "cancelada":
      return "fora_do_ar";

    case "em_atraso": {
      if (!assinatura.foraDoArEm) {
        return "painel_bloqueado";
      }
      const dataForaDoAr = new Date(assinatura.foraDoArEm);
      return agora.getTime() < dataForaDoAr.getTime()
        ? "painel_bloqueado"
        : "fora_do_ar";
    }

    case "cancelamento_agendado": {
      if (!assinatura.periodoFim) {
        return "liberado";
      }
      const dataFim = new Date(assinatura.periodoFim);
      return agora.getTime() <= dataFim.getTime() ? "liberado" : "fora_do_ar";
    }

    case "ativa":
      return "liberado";

    default:
      return "aguardando_pagamento";
  }
}

export function proximoPeriodo(
  inicio: Date | string,
  planoId: PlanoId = "vitrine",
  diaAncora?: number
): Date {
  const d = typeof inicio === "string" ? new Date(inicio) : new Date(inicio.getTime());
  const ano = d.getUTCFullYear();
  const mes = d.getUTCMonth();
  const ancora = diaAncora !== undefined ? diaAncora : d.getUTCDate();

  const mesDoVencimento = mes + (planoId === "vitrine_anual" ? 12 : 1);
  const proximoAno = ano + Math.floor(mesDoVencimento / 12);
  const proximoMes = mesDoVencimento % 12;

  const diasNoProximoMes = new Date(Date.UTC(proximoAno, proximoMes + 1, 0)).getUTCDate();
  const diaFinal = Math.min(ancora, diasNoProximoMes);

  return new Date(
    Date.UTC(
      proximoAno,
      proximoMes,
      diaFinal,
      d.getUTCHours(),
      d.getUTCMinutes(),
      d.getUTCSeconds(),
      d.getUTCMilliseconds()
    )
  );
}

export function dataGerarPix(periodoFim: Date | string): Date {
  const d = typeof periodoFim === "string" ? new Date(periodoFim) : new Date(periodoFim.getTime());
  return new Date(d.getTime() - 5 * 24 * 60 * 60 * 1000);
}

export interface ElegivelReembolsoParams {
  primeiraCobrancaPagaEm?: Date | string | null;
  agora?: Date | string;
  creditosCompradosConsumidos: number;
}

export interface ElegivelReembolsoResultado {
  elegivel: boolean;
  motivo?: string;
}

export function elegivelReembolso({
  primeiraCobrancaPagaEm,
  agora,
  creditosCompradosConsumidos,
}: ElegivelReembolsoParams): ElegivelReembolsoResultado {
  if (!primeiraCobrancaPagaEm) {
    return {
      elegivel: false,
      motivo: "Nenhuma cobrança foi paga ainda.",
    };
  }

  if (creditosCompradosConsumidos > 0) {
    return {
      elegivel: false,
      motivo: "Já foi usado crédito comprado para gerar 3D.",
    };
  }

  const dataPaga =
    typeof primeiraCobrancaPagaEm === "string"
      ? new Date(primeiraCobrancaPagaEm)
      : primeiraCobrancaPagaEm;
  const dataAgora = agora
    ? typeof agora === "string"
      ? new Date(agora)
      : agora
    : new Date();

  const SETE_DIAS_MS = 7 * 24 * 60 * 60 * 1000;
  const tempoDecorrido = dataAgora.getTime() - dataPaga.getTime();

  if (tempoDecorrido < 0) {
    return {
      elegivel: false,
      motivo: "Data da consulta é anterior ao pagamento.",
    };
  }

  if (tempoDecorrido > SETE_DIAS_MS) {
    return {
      elegivel: false,
      motivo: "Prazo de 7 dias para reembolso expirado.",
    };
  }

  return { elegivel: true };
}

export interface ValidarTrocaDePlanoParams {
  planoAtual: PlanoId | string;
  planoNovo: PlanoId | string;
  produtosDaLoja: number;
}

export interface ValidarTrocaDePlanoResultado {
  ok: boolean;
  motivo?: string;
}

export function validarTrocaDePlano({
  planoAtual,
  planoNovo,
  produtosDaLoja,
}: ValidarTrocaDePlanoParams): ValidarTrocaDePlanoResultado {
  if (planoAtual === planoNovo) {
    return {
      ok: false,
      motivo: "O plano selecionado é o mesmo plano atual.",
    };
  }

  const planoDestino = PLANOS[planoNovo];
  if (!planoDestino) {
    return {
      ok: false,
      motivo: "Plano informado é inválido.",
    };
  }

  const limiteNovo = limiteArmacoes(planoNovo);
  if (limiteNovo !== null && produtosDaLoja > limiteNovo) {
    return {
      ok: false,
      motivo: `Você tem ${produtosDaLoja} armações e o plano ${planoDestino.nome} permite ${limiteNovo}. Remova armações antes de trocar.`,
    };
  }

  return { ok: true };
}

export interface DecidirDebitoResultado {
  usadosBoasVindas: number;
  usadosPack: number;
}

export function decidirDebito(
  saldo: SaldoCreditos,
  qtd: number
): DecidirDebitoResultado {
  if (qtd <= 0) {
    throw new Error("Quantidade deve ser maior que zero.");
  }

  // Boas-vindas primeiro: vencem antes dos creditos comprados.
  const saldoBoasVindas = Math.max(0, saldo.boasVindas ?? 0);
  const saldoPack = Math.max(0, saldo.pack ?? 0);
  const total = saldoBoasVindas + saldoPack;

  if (total < qtd) {
    throw new Error("saldo_insuficiente");
  }

  const usadosBoasVindas = Math.min(saldoBoasVindas, qtd);
  const usadosPack = qtd - usadosBoasVindas;

  return {
    usadosBoasVindas,
    usadosPack,
  };
}

export function formatarValorReais(
  centavos: number | null | undefined,
  comSimbolo: boolean = true
): string {
  return formatarReais(centavos, comSimbolo);
}
