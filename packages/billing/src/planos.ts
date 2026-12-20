import type { PlanoId } from "./tipos";
export type { PlanoId };

export interface Plano {
  id: PlanoId;
  nome: string;
  precoCentavos: number;
  limiteArmacoes: number | null;
  creditosInclusos: number;
  permiteVariasLojas: boolean;
}

// Modelo de docs/decisoes/planos.md: mensalidade por loja, armacoes ilimitadas,
// 3D pago a parte por creditos (nenhum credito incluso no plano).
export const PLANOS: Record<string, Plano> = {
  vitrine: {
    id: "vitrine",
    nome: "Vitrine",
    precoCentavos: 12990,
    limiteArmacoes: null,
    creditosInclusos: 0,
    permiteVariasLojas: true,
  },
  vitrine_anual: {
    id: "vitrine_anual",
    nome: "Vitrine anual",
    precoCentavos: 129900,
    limiteArmacoes: null,
    creditosInclusos: 0,
    permiteVariasLojas: true,
  },
};

/** Creditos de 3D que cada loja ganha na primeira mensalidade paga. */
export const CREDITOS_BOAS_VINDAS = 10;
export const VALIDADE_BOAS_VINDAS_DIAS = 90;
export const VALIDADE_CREDITO_COMPRADO_MESES = 12;

export function vencimentoBoasVindas(entregueEm: Date): Date {
  return new Date(entregueEm.getTime() + VALIDADE_BOAS_VINDAS_DIAS * 24 * 60 * 60 * 1000);
}

export function vencimentoCreditoComprado(compradoEm: Date): Date {
  const vence = new Date(compradoEm.getTime());
  vence.setUTCMonth(vence.getUTCMonth() + VALIDADE_CREDITO_COMPRADO_MESES);
  return vence;
}

/** Desconto em todas as lojas quando a otica tem 2 ou mais. */
export const DESCONTO_VARIAS_LOJAS = 0.1;

export interface PrecoAssinaturaParams {
  planoId: PlanoId | string;
  lojas: number;
}

/** Valor de um ciclo da assinatura (mes ou ano) para a quantidade de lojas da otica. */
export function precoAssinatura({ planoId, lojas }: PrecoAssinaturaParams): number {
  const plano = PLANOS[planoId];
  if (!plano) {
    throw new Error(`Plano '${planoId}' desconhecido.`);
  }
  if (!Number.isInteger(lojas) || lojas < 1) {
    throw new Error("A otica precisa ter ao menos uma loja.");
  }
  const porLoja =
    lojas >= 2 ? Math.round(plano.precoCentavos * (1 - DESCONTO_VARIAS_LOJAS)) : plano.precoCentavos;
  return porLoja * lojas;
}

export interface ResumoCobrancaConsolidadaParams {
  planoId: PlanoId | string;
  lojasAtivas: number;
}

export interface ResumoCobrancaConsolidada {
  planoId: PlanoId;
  lojasAtivas: number;
  descontoAplicado: boolean;
  percentualDesconto: number;
  precoUnitarioSemDescontoCentavos: number;
  precoUnitarioComDescontoCentavos: number;
  totalSemDescontoCentavos: number;
  totalCentavos: number;
  economiaCentavos: number;
  simulacaoDuasLojasMensalCentavos: number;
  simulacaoDuasLojasAnualCentavos: number;
}

/**
 * Resumo da cobranca consolidada de um Lojista considerando a regra de 10%
 * de desconto em todas as Lojas a partir da segunda unidade ativa.
 */
export function resumoCobrancaConsolidada({
  planoId,
  lojasAtivas,
}: ResumoCobrancaConsolidadaParams): ResumoCobrancaConsolidada {
  const plano = PLANOS[planoId];
  if (!plano) {
    throw new Error(`Plano '${planoId}' desconhecido.`);
  }
  if (!Number.isInteger(lojasAtivas) || lojasAtivas < 1) {
    throw new Error("O Lojista precisa ter ao menos uma Loja.");
  }

  const descontoAplicado = lojasAtivas >= 2;
  const percentualDesconto = descontoAplicado ? Math.round(DESCONTO_VARIAS_LOJAS * 100) : 0;
  const precoUnitarioSemDescontoCentavos = plano.precoCentavos;
  const precoUnitarioComDescontoCentavos = descontoAplicado
    ? Math.round(plano.precoCentavos * (1 - DESCONTO_VARIAS_LOJAS))
    : plano.precoCentavos;
  const totalSemDescontoCentavos = precoUnitarioSemDescontoCentavos * lojasAtivas;
  const totalCentavos = precoAssinatura({ planoId: plano.id, lojas: lojasAtivas });
  const economiaCentavos = totalSemDescontoCentavos - totalCentavos;

  return {
    planoId: plano.id,
    lojasAtivas,
    descontoAplicado,
    percentualDesconto,
    precoUnitarioSemDescontoCentavos,
    precoUnitarioComDescontoCentavos,
    totalSemDescontoCentavos,
    totalCentavos,
    economiaCentavos,
    simulacaoDuasLojasMensalCentavos: precoAssinatura({ planoId: "vitrine", lojas: 2 }),
    simulacaoDuasLojasAnualCentavos: precoAssinatura({ planoId: "vitrine_anual", lojas: 2 }),
  };
}

export interface PackCreditos {
  quantidade: number;
  precoCentavos: number;
}

export const PACKS_CREDITOS: Record<number, number> = {
  1: 990,
  5: 4703,
  10: 8910,
  20: 16830,
  50: 39600,
  100: 74250,
};

export const LISTA_PACKS_CREDITOS: PackCreditos[] = [
  { quantidade: 1, precoCentavos: 990 },
  { quantidade: 5, precoCentavos: 4703 },
  { quantidade: 10, precoCentavos: 8910 },
  { quantidade: 20, precoCentavos: 16830 },
  { quantidade: 50, precoCentavos: 39600 },
  { quantidade: 100, precoCentavos: 74250 },
];

export function precoPack(quantidade: number): number {
  const preco = PACKS_CREDITOS[quantidade];
  if (preco === undefined) {
    throw new Error(`Pack de creditos com quantidade ${quantidade} nao encontrado.`);
  }
  return preco;
}

export function limiteArmacoes(planoId: string): number | null {
  const plano = PLANOS[planoId];
  if (!plano) {
    throw new Error(`Plano '${planoId}' desconhecido.`);
  }
  return plano.limiteArmacoes;
}
