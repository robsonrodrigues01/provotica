export type PlanoId = "essencial" | "profissional" | "rede" | "ilimitado";

export type FormaPagamento = "cartao" | "pix" | "cortesia";

export type StatusAssinatura =
  | "aguardando_pagamento"
  | "ativa"
  | "em_atraso"
  | "cancelamento_agendado"
  | "cancelada";

export type AcessoLoja =
  | "liberado"
  | "painel_bloqueado"
  | "fora_do_ar"
  | "aguardando_pagamento";

export type TipoCobranca = "assinatura" | "mensalidade_pix" | "pack";

export type StatusCobranca =
  | "pendente"
  | "paga"
  | "expirada"
  | "falhou"
  | "reembolsada";

export interface Assinatura {
  id: string;
  lojaId: string;
  planoId: PlanoId;
  formaPagamento: FormaPagamento;
  status: StatusAssinatura;
  gatewayAssinaturaId?: string | null;
  gatewayClienteId?: string | null;
  periodoInicio?: Date | string | null;
  periodoFim?: Date | string | null;
  proximaCobrancaEm?: Date | string | null;
  cancelarNoFimDoCiclo?: boolean | null;
  canceladaEm?: Date | string | null;
  planoPendenteId?: PlanoId | null;
  atrasoDesde?: Date | string | null;
  foraDoArEm?: Date | string | null;
  primeiraCobrancaPagaEm?: Date | string | null;
  creditosPlanoEntregues?: boolean | null;
  criadaEm?: Date | string;
  atualizadaEm?: Date | string;
}

export interface Cobranca {
  id: string;
  lojaId: string;
  tipo: TipoCobranca;
  gatewayId?: string | null;
  valorCentavos: number;
  status: StatusCobranca;
  vencimentoEm?: Date | string | null;
  expiraEm?: Date | string | null;
  pagaEm?: Date | string | null;
  packQtd?: number | null;
  planoId?: PlanoId | null;
  brCode?: string | null;
  brCodeImagem?: string | null;
  externoId?: string | null;
  criadaEm?: Date | string;
}

export type OrigemCredito = "plano" | "pack";

export type TipoMovimentoCredito =
  | "inclusao_plano"
  | "compra_pack"
  | "consumo"
  | "devolucao"
  | "encerramento_plano"
  | "expiracao_pack";

export interface MovimentoCredito {
  id?: number | string;
  lojaId: string;
  origem: OrigemCredito;
  tipo: TipoMovimentoCredito;
  quantidade: number;
  referencia?: string | null;
  chave?: string | null;
  expiraEm?: Date | string | null;
  criadoEm?: Date | string;
}

export interface SaldoCreditos {
  plano: number;
  pack: number;
  total: number;
}

export interface PedidoReembolso {
  id?: string;
  lojaId: string;
  cobrancaId: string;
  motivo: string;
  status: "pendente" | "feito" | "negado";
  criadoEm?: Date | string;
}
