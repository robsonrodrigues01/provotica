// packages/db/src/billing.ts
// Modulo de cobranca, assinaturas e creditos do Provotica (Fase 5)
// Leitura com withLoja (papel provotica_app sob RLS)
// Escrita com getSqlOwner() (papel dono do banco)

import { withLoja, getSqlOwner, reintentarConexao } from "./connection";
import { tratarErroPostgres } from "./lojas";

export type FormaPagamento = "cartao" | "pix" | "cortesia";

export type StatusAssinatura =
  | "aguardando_pagamento"
  | "ativa"
  | "em_atraso"
  | "cancelamento_agendado"
  | "cancelada";

export type TipoCobranca = "assinatura" | "mensalidade_pix" | "pack";

export type StatusCobranca =
  | "pendente"
  | "paga"
  | "expirada"
  | "falhou"
  | "reembolsada";

export type OrigemCredito = "plano" | "pack";

export type TipoMovimentoCredito =
  | "inclusao_plano"
  | "compra_pack"
  | "consumo"
  | "devolucao"
  | "encerramento_plano"
  | "expiracao_pack";

export type StatusReembolso = "pendente" | "feito" | "negado";

export interface Assinatura {
  id: string;
  lojaId: string;
  planoId: string;
  formaPagamento: FormaPagamento;
  status: StatusAssinatura;
  gatewayAssinaturaId: string | null;
  gatewayClienteId: string | null;
  periodoInicio: Date | null;
  periodoFim: Date | null;
  proximaCobrancaEm: Date | null;
  cancelarNoFimDoCiclo: boolean;
  canceladaEm: Date | null;
  planoPendenteId: string | null;
  atrasoDesde: Date | null;
  foraDoArEm: Date | null;
  primeiraCobrancaPagaEm: Date | null;
  creditosPlanoEntregues: boolean;
  criadaEm: Date;
  atualizadaEm: Date;
}

export interface Cobranca {
  id: string;
  lojaId: string;
  tipo: TipoCobranca;
  gatewayId: string | null;
  valorCentavos: number;
  status: StatusCobranca;
  vencimentoEm: Date | null;
  expiraEm: Date | null;
  pagaEm: Date | null;
  packQtd: number | null;
  planoId: string | null;
  brCode: string | null;
  brCodeImagem: string | null;
  externoId: string | null;
  criadaEm: Date;
}

export interface WebhookEvento {
  id: string;
  tipo: string;
  recebidoEm: Date;
  processadoEm: Date | null;
  resultado: string | null;
  erro: string | null;
}

export interface CreditoMovimento {
  id: number;
  lojaId: string;
  origem: OrigemCredito;
  tipo: TipoMovimentoCredito;
  quantidade: number;
  referencia: string | null;
  chave: string | null;
  expiraEm: Date | null;
  criadoEm: Date;
}

export interface SaldoCreditos {
  plano: number;
  pack: number;
  total: number;
}

export interface PedidoReembolso {
  id: string;
  lojaId: string;
  cobrancaId: string;
  motivo: string;
  status: StatusReembolso;
  criadoEm: Date;
}

export interface Aviso {
  id: string;
  lojaId: string;
  tipo: string;
  referencia: string;
  criadoEm: Date;
}

export interface EmailSaida {
  id: string;
  lojaId: string | null;
  para: string;
  assunto: string;
  corpo: string;
  enviadoEm: Date | null;
  driver: string | null;
  criadaEm?: Date;
}

export interface DebitoResultado {
  ok: boolean;
  usadosPlano: number;
  usadosPack: number;
}

export interface CreditarLojaParams {
  lojaId: string;
  origem: OrigemCredito;
  quantidade: number;
  tipo: TipoMovimentoCredito;
  referencia?: string | null;
  chave?: string | null;
  expiraEm?: Date | null;
}

export interface DebitarCreditosParams {
  lojaId: string;
  quantidade: number;
  referencia: string;
  chave: string;
}

export interface DevolverCreditosParams {
  lojaId: string;
  chaveDebito: string;
  chaveDevolucao: string;
}

export interface SalvarAssinaturaDados {
  lojaId: string;
  planoId: string;
  formaPagamento: FormaPagamento;
  status: StatusAssinatura;
  gatewayAssinaturaId?: string | null;
  gatewayClienteId?: string | null;
  periodoInicio?: Date | null;
  periodoFim?: Date | null;
  proximaCobrancaEm?: Date | null;
  cancelarNoFimDoCiclo?: boolean;
  canceladaEm?: Date | null;
  planoPendenteId?: string | null;
  atrasoDesde?: Date | null;
  foraDoArEm?: Date | null;
  primeiraCobrancaPagaEm?: Date | null;
  creditosPlanoEntregues?: boolean;
}

export interface RegistrarCobrancaDados {
  id?: string;
  lojaId: string;
  tipo: TipoCobranca;
  gatewayId?: string | null;
  valorCentavos: number;
  status: StatusCobranca;
  vencimentoEm?: Date | null;
  expiraEm?: Date | null;
  pagaEm?: Date | null;
  packQtd?: number | null;
  planoId?: string | null;
  brCode?: string | null;
  brCodeImagem?: string | null;
  externoId?: string | null;
}

export interface CriarPedidoReembolsoDados {
  lojaId: string;
  cobrancaId: string;
  motivo: string;
}

export interface GravarEmailSaidaDados {
  lojaId?: string | null;
  para: string;
  assunto: string;
  corpo: string;
  driver?: string | null;
}

function paraData(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Date) return val;
  return new Date(String(val));
}

function mapearAssinatura(r: Record<string, unknown>): Assinatura {
  return {
    id: String(r.id),
    lojaId: String(r.loja_id),
    planoId: String(r.plano_id),
    formaPagamento: r.forma_pagamento as FormaPagamento,
    status: r.status as StatusAssinatura,
    gatewayAssinaturaId: r.gateway_assinatura_id ? String(r.gateway_assinatura_id) : null,
    gatewayClienteId: r.gateway_cliente_id ? String(r.gateway_cliente_id) : null,
    periodoInicio: paraData(r.periodo_inicio),
    periodoFim: paraData(r.periodo_fim),
    proximaCobrancaEm: paraData(r.proxima_cobranca_em),
    cancelarNoFimDoCiclo: Boolean(r.cancelar_no_fim_do_ciclo),
    canceladaEm: paraData(r.cancelada_em),
    planoPendenteId: r.plano_pendente_id ? String(r.plano_pendente_id) : null,
    atrasoDesde: paraData(r.atraso_desde),
    foraDoArEm: paraData(r.fora_do_ar_em),
    primeiraCobrancaPagaEm: paraData(r.primeira_cobranca_paga_em),
    creditosPlanoEntregues: Boolean(r.creditos_plano_entregues),
    criadaEm: paraData(r.criada_em)!,
    atualizadaEm: paraData(r.atualizada_em)!,
  };
}

function mapearCobranca(r: Record<string, unknown>): Cobranca {
  return {
    id: String(r.id),
    lojaId: String(r.loja_id),
    tipo: r.tipo as TipoCobranca,
    gatewayId: r.gateway_id ? String(r.gateway_id) : null,
    valorCentavos: Number(r.valor_centavos),
    status: r.status as StatusCobranca,
    vencimentoEm: paraData(r.vencimento_em),
    expiraEm: paraData(r.expira_em),
    pagaEm: paraData(r.paga_em),
    packQtd: r.pack_qtd != null ? Number(r.pack_qtd) : null,
    planoId: r.plano_id ? String(r.plano_id) : null,
    brCode: r.br_code ? String(r.br_code) : null,
    brCodeImagem: r.br_code_imagem ? String(r.br_code_imagem) : null,
    externoId: r.externo_id ? String(r.externo_id) : null,
    criadaEm: paraData(r.criada_em)!,
  };
}

function mapearCreditoMovimento(r: Record<string, unknown>): CreditoMovimento {
  return {
    id: Number(r.id),
    lojaId: String(r.loja_id),
    origem: r.origem as OrigemCredito,
    tipo: r.tipo as TipoMovimentoCredito,
    quantidade: Number(r.quantidade),
    referencia: r.referencia ? String(r.referencia) : null,
    chave: r.chave ? String(r.chave) : null,
    expiraEm: paraData(r.expira_em),
    criadoEm: paraData(r.criado_em)!,
  };
}

function mapearPedidoReembolso(r: Record<string, unknown>): PedidoReembolso {
  return {
    id: String(r.id),
    lojaId: String(r.loja_id),
    cobrancaId: String(r.cobranca_id),
    motivo: String(r.motivo),
    status: r.status as StatusReembolso,
    criadoEm: paraData(r.criado_em)!,
  };
}

// ---------------------------------------------------------------------------
// Funcoes de leitura: usam withLoja (papel provotica_app sujeito a RLS)
// ---------------------------------------------------------------------------

export async function saldoDaLoja(lojaId: string): Promise<SaldoCreditos> {
  return withLoja(lojaId, async (sql) => {
    try {
      const rows = await sql<{ origem: string; soma: string | number }[]>`
        SELECT origem, COALESCE(SUM(quantidade), 0) AS soma
        FROM creditos_movimentos
        GROUP BY origem
      `;

      let plano = 0;
      let pack = 0;
      for (const r of rows) {
        const val = Math.max(0, Number(r.soma));
        if (r.origem === "plano") plano = val;
        else if (r.origem === "pack") pack = val;
      }

      return {
        plano,
        pack,
        total: plano + pack,
      };
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function extratoDaLoja(
  lojaId: string,
  opcoes?: { limite?: number; antesDeId?: number | string },
): Promise<CreditoMovimento[]> {
  return withLoja(lojaId, async (sql) => {
    try {
      const limite = Math.min(Math.max(1, opcoes?.limite ?? 50), 100);
      const antesDeId = opcoes?.antesDeId ? Number(opcoes.antesDeId) : null;

      const rows = await sql<Record<string, unknown>[]>`
        SELECT id, loja_id, origem, tipo, quantidade, referencia, chave, expira_em, criado_em
        FROM creditos_movimentos
        WHERE ${antesDeId ? sql`id < ${antesDeId}` : sql`1=1`}
        ORDER BY id DESC
        LIMIT ${limite}
      `;

      return rows.map(mapearCreditoMovimento);
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function assinaturaDaLoja(lojaId: string): Promise<Assinatura | null> {
  return withLoja(lojaId, async (sql) => {
    try {
      const rows = await sql<Record<string, unknown>[]>`
        SELECT *
        FROM assinaturas
        LIMIT 1
      `;
      if (rows.length === 0) return null;
      return mapearAssinatura(rows[0]);
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function cobrancasDaLoja(lojaId: string): Promise<Cobranca[]> {
  return withLoja(lojaId, async (sql) => {
    try {
      const rows = await sql<Record<string, unknown>[]>`
        SELECT *
        FROM cobrancas
        ORDER BY criada_em DESC
      `;
      return rows.map(mapearCobranca);
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function pedidosReembolsoDaLoja(lojaId: string): Promise<PedidoReembolso[]> {
  return withLoja(lojaId, async (sql) => {
    try {
      const rows = await sql<Record<string, unknown>[]>`
        SELECT *
        FROM reembolso_pedidos
        ORDER BY criado_em DESC
      `;
      return rows.map(mapearPedidoReembolso);
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

// ---------------------------------------------------------------------------
// Funcoes de escrita: usam getSqlOwner() sob reintentarConexao
// ---------------------------------------------------------------------------

export async function creditarLoja(
  paramsOrLojaId: CreditarLojaParams | string,
  origem?: OrigemCredito,
  quantidade?: number,
  tipo?: TipoMovimentoCredito,
  referencia?: string | null,
  chave?: string | null,
  expiraEm?: Date | null,
): Promise<boolean> {
  let pLojaId: string;
  let pOrigem: OrigemCredito;
  let pQtd: number;
  let pTipo: TipoMovimentoCredito;
  let pRef: string | null;
  let pChave: string | null;
  let pExpira: Date | null;

  if (typeof paramsOrLojaId === "object") {
    pLojaId = paramsOrLojaId.lojaId;
    pOrigem = paramsOrLojaId.origem;
    pQtd = paramsOrLojaId.quantidade;
    pTipo = paramsOrLojaId.tipo;
    pRef = paramsOrLojaId.referencia ?? null;
    pChave = paramsOrLojaId.chave ?? null;
    pExpira = paramsOrLojaId.expiraEm ?? null;
  } else {
    pLojaId = paramsOrLojaId;
    pOrigem = origem!;
    pQtd = quantidade!;
    pTipo = tipo!;
    pRef = referencia ?? null;
    pChave = chave ?? null;
    pExpira = expiraEm ?? null;
  }

  return reintentarConexao(async () => {
    const sql = getSqlOwner();
    try {
      const rows = await sql<{ creditos_creditar: boolean }[]>`
        SELECT creditos_creditar(
          ${pLojaId}::uuid,
          ${pOrigem},
          ${pQtd},
          ${pTipo},
          ${pRef},
          ${pChave},
          ${pExpira}
        )
      `;
      return Boolean(rows[0]?.creditos_creditar);
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function debitarCreditos(
  paramsOrLojaId: DebitarCreditosParams | string,
  quantidade?: number,
  referencia?: string,
  chave?: string,
): Promise<DebitoResultado> {
  let pLojaId: string;
  let pQtd: number;
  let pRef: string;
  let pChave: string;

  if (typeof paramsOrLojaId === "object") {
    pLojaId = paramsOrLojaId.lojaId;
    pQtd = paramsOrLojaId.quantidade;
    pRef = paramsOrLojaId.referencia;
    pChave = paramsOrLojaId.chave;
  } else {
    pLojaId = paramsOrLojaId;
    pQtd = quantidade!;
    pRef = referencia!;
    pChave = chave!;
  }

  return reintentarConexao(async () => {
    const sql = getSqlOwner();
    try {
      const rows = await sql<{
        creditos_debitar: {
          ok: boolean;
          usados_plano: number;
          usados_pack: number;
        };
      }[]>`
        SELECT creditos_debitar(
          ${pLojaId}::uuid,
          ${pQtd},
          ${pRef},
          ${pChave}
        )
      `;
      const res = rows[0]?.creditos_debitar;
      return {
        ok: Boolean(res?.ok),
        usadosPlano: Number(res?.usados_plano ?? 0),
        usadosPack: Number(res?.usados_pack ?? 0),
      };
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function devolverCreditos(
  paramsOrLojaId: DevolverCreditosParams | string,
  chaveDebito?: string,
  chaveDevolucao?: string,
): Promise<boolean> {
  let pLojaId: string;
  let pDebito: string;
  let pDevolucao: string;

  if (typeof paramsOrLojaId === "object") {
    pLojaId = paramsOrLojaId.lojaId;
    pDebito = paramsOrLojaId.chaveDebito;
    pDevolucao = paramsOrLojaId.chaveDevolucao;
  } else {
    pLojaId = paramsOrLojaId;
    pDebito = chaveDebito!;
    pDevolucao = chaveDevolucao!;
  }

  return reintentarConexao(async () => {
    const sql = getSqlOwner();
    try {
      const rows = await sql<{ creditos_devolver: boolean }[]>`
        SELECT creditos_devolver(
          ${pLojaId}::uuid,
          ${pDebito},
          ${pDevolucao}
        )
      `;
      return Boolean(rows[0]?.creditos_devolver);
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function encerrarCreditosDoPlano(
  lojaId: string,
  chave: string,
): Promise<void> {
  return reintentarConexao(async () => {
    const sql = getSqlOwner();
    try {
      await sql`
        SELECT creditos_encerrar_plano(
          ${lojaId}::uuid,
          ${chave}
        )
      `;
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function expirarPacksVencidos(agora?: Date): Promise<number> {
  return reintentarConexao(async () => {
    const sql = getSqlOwner();
    try {
      const rows = await sql<{ creditos_expirar_packs: number }[]>`
        SELECT creditos_expirar_packs(${agora ?? new Date()})
      `;
      return Number(rows[0]?.creditos_expirar_packs ?? 0);
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function salvarAssinatura(
  dados: SalvarAssinaturaDados,
): Promise<Assinatura> {
  return reintentarConexao(async () => {
    const sql = getSqlOwner();
    try {
      const rows = await sql<Record<string, unknown>[]>`
        INSERT INTO assinaturas (
          loja_id,
          plano_id,
          forma_pagamento,
          status,
          gateway_assinatura_id,
          gateway_cliente_id,
          periodo_inicio,
          periodo_fim,
          proxima_cobranca_em,
          cancelar_no_fim_do_ciclo,
          cancelada_em,
          plano_pendente_id,
          atraso_desde,
          fora_do_ar_em,
          primeira_cobranca_paga_em,
          creditos_plano_entregues,
          atualizada_em
        )
        VALUES (
          ${dados.lojaId}::uuid,
          ${dados.planoId},
          ${dados.formaPagamento},
          ${dados.status},
          ${dados.gatewayAssinaturaId ?? null},
          ${dados.gatewayClienteId ?? null},
          ${dados.periodoInicio ?? null},
          ${dados.periodoFim ?? null},
          ${dados.proximaCobrancaEm ?? null},
          ${dados.cancelarNoFimDoCiclo ?? false},
          ${dados.canceladaEm ?? null},
          ${dados.planoPendenteId ?? null},
          ${dados.atrasoDesde ?? null},
          ${dados.foraDoArEm ?? null},
          ${dados.primeiraCobrancaPagaEm ?? null},
          ${dados.creditosPlanoEntregues ?? false},
          now()
        )
        ON CONFLICT (loja_id) DO UPDATE SET
          plano_id = EXCLUDED.plano_id,
          forma_pagamento = EXCLUDED.forma_pagamento,
          status = EXCLUDED.status,
          gateway_assinatura_id = COALESCE(EXCLUDED.gateway_assinatura_id, assinaturas.gateway_assinatura_id),
          gateway_cliente_id = COALESCE(EXCLUDED.gateway_cliente_id, assinaturas.gateway_cliente_id),
          periodo_inicio = COALESCE(EXCLUDED.periodo_inicio, assinaturas.periodo_inicio),
          periodo_fim = COALESCE(EXCLUDED.periodo_fim, assinaturas.periodo_fim),
          proxima_cobranca_em = COALESCE(EXCLUDED.proxima_cobranca_em, assinaturas.proxima_cobranca_em),
          cancelar_no_fim_do_ciclo = EXCLUDED.cancelar_no_fim_do_ciclo,
          cancelada_em = COALESCE(EXCLUDED.cancelada_em, assinaturas.cancelada_em),
          plano_pendente_id = EXCLUDED.plano_pendente_id,
          atraso_desde = EXCLUDED.atraso_desde,
          fora_do_ar_em = EXCLUDED.fora_do_ar_em,
          primeira_cobranca_paga_em = COALESCE(EXCLUDED.primeira_cobranca_paga_em, assinaturas.primeira_cobranca_paga_em),
          creditos_plano_entregues = EXCLUDED.creditos_plano_entregues,
          atualizada_em = now()
        RETURNING *
      `;
      return mapearAssinatura(rows[0]);
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function atualizarAssinatura(
  lojaId: string,
  parcial: Partial<Assinatura>,
): Promise<Assinatura | null> {
  return reintentarConexao(async () => {
    const sql = getSqlOwner();
    try {
      const rows = await sql<Record<string, unknown>[]>`
        UPDATE assinaturas SET
          plano_id = CASE WHEN ${parcial.planoId !== undefined} THEN ${parcial.planoId ?? null} ELSE plano_id END,
          forma_pagamento = CASE WHEN ${parcial.formaPagamento !== undefined} THEN ${parcial.formaPagamento ?? null} ELSE forma_pagamento END,
          status = CASE WHEN ${parcial.status !== undefined} THEN ${parcial.status ?? null} ELSE status END,
          gateway_assinatura_id = CASE WHEN ${parcial.gatewayAssinaturaId !== undefined} THEN ${parcial.gatewayAssinaturaId ?? null} ELSE gateway_assinatura_id END,
          gateway_cliente_id = CASE WHEN ${parcial.gatewayClienteId !== undefined} THEN ${parcial.gatewayClienteId ?? null} ELSE gateway_cliente_id END,
          periodo_inicio = CASE WHEN ${parcial.periodoInicio !== undefined} THEN ${parcial.periodoInicio ?? null} ELSE periodo_inicio END,
          periodo_fim = CASE WHEN ${parcial.periodoFim !== undefined} THEN ${parcial.periodoFim ?? null} ELSE periodo_fim END,
          proxima_cobranca_em = CASE WHEN ${parcial.proximaCobrancaEm !== undefined} THEN ${parcial.proximaCobrancaEm ?? null} ELSE proxima_cobranca_em END,
          cancelar_no_fim_do_ciclo = CASE WHEN ${parcial.cancelarNoFimDoCiclo !== undefined} THEN ${parcial.cancelarNoFimDoCiclo ?? false} ELSE cancelar_no_fim_do_ciclo END,
          cancelada_em = CASE WHEN ${parcial.canceladaEm !== undefined} THEN ${parcial.canceladaEm ?? null} ELSE cancelada_em END,
          plano_pendente_id = CASE WHEN ${parcial.planoPendenteId !== undefined} THEN ${parcial.planoPendenteId ?? null} ELSE plano_pendente_id END,
          atraso_desde = CASE WHEN ${parcial.atrasoDesde !== undefined} THEN ${parcial.atrasoDesde ?? null} ELSE atraso_desde END,
          fora_do_ar_em = CASE WHEN ${parcial.foraDoArEm !== undefined} THEN ${parcial.foraDoArEm ?? null} ELSE fora_do_ar_em END,
          primeira_cobranca_paga_em = CASE WHEN ${parcial.primeiraCobrancaPagaEm !== undefined} THEN ${parcial.primeiraCobrancaPagaEm ?? null} ELSE primeira_cobranca_paga_em END,
          creditos_plano_entregues = CASE WHEN ${parcial.creditosPlanoEntregues !== undefined} THEN ${parcial.creditosPlanoEntregues ?? false} ELSE creditos_plano_entregues END,
          atualizada_em = now()
        WHERE loja_id = ${lojaId}::uuid
        RETURNING *
      `;
      if (rows.length === 0) return null;
      return mapearAssinatura(rows[0]);
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function registrarCobranca(
  dados: RegistrarCobrancaDados,
): Promise<Cobranca> {
  return reintentarConexao(async () => {
    const sql = getSqlOwner();
    try {
      const rows = await sql<Record<string, unknown>[]>`
        INSERT INTO cobrancas (
          id,
          loja_id,
          tipo,
          gateway_id,
          valor_centavos,
          status,
          vencimento_em,
          expira_em,
          paga_em,
          pack_qtd,
          plano_id,
          br_code,
          br_code_imagem,
          externo_id,
          criada_em
        )
        VALUES (
          ${dados.id ? sql`${dados.id}::uuid` : sql`gen_random_uuid()`},
          ${dados.lojaId}::uuid,
          ${dados.tipo},
          ${dados.gatewayId ?? null},
          ${dados.valorCentavos},
          ${dados.status},
          ${dados.vencimentoEm ?? null},
          ${dados.expiraEm ?? null},
          ${dados.pagaEm ?? null},
          ${dados.packQtd ?? null},
          ${dados.planoId ?? null},
          ${dados.brCode ?? null},
          ${dados.brCodeImagem ?? null},
          ${dados.externoId ?? null},
          now()
        )
        RETURNING *
      `;
      return mapearCobranca(rows[0]);
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function atualizarCobranca(
  gatewayIdOuId: string,
  parcial: Partial<Cobranca>,
): Promise<Cobranca | null> {
  return reintentarConexao(async () => {
    const sql = getSqlOwner();
    try {
      const rows = await sql<Record<string, unknown>[]>`
        UPDATE cobrancas SET
          status = CASE WHEN ${parcial.status !== undefined} THEN ${parcial.status ?? null} ELSE status END,
          paga_em = CASE WHEN ${parcial.pagaEm !== undefined} THEN ${parcial.pagaEm ?? null} ELSE paga_em END,
          vencimento_em = CASE WHEN ${parcial.vencimentoEm !== undefined} THEN ${parcial.vencimentoEm ?? null} ELSE vencimento_em END,
          expira_em = CASE WHEN ${parcial.expiraEm !== undefined} THEN ${parcial.expiraEm ?? null} ELSE expira_em END,
          gateway_id = CASE WHEN ${parcial.gatewayId !== undefined} THEN ${parcial.gatewayId ?? null} ELSE gateway_id END,
          br_code = CASE WHEN ${parcial.brCode !== undefined} THEN ${parcial.brCode ?? null} ELSE br_code END,
          br_code_imagem = CASE WHEN ${parcial.brCodeImagem !== undefined} THEN ${parcial.brCodeImagem ?? null} ELSE br_code_imagem END,
          externo_id = CASE WHEN ${parcial.externoId !== undefined} THEN ${parcial.externoId ?? null} ELSE externo_id END
        WHERE gateway_id = ${gatewayIdOuId}
           OR id::text = ${gatewayIdOuId}
           OR externo_id = ${gatewayIdOuId}
        RETURNING *
      `;
      if (rows.length === 0) return null;
      return mapearCobranca(rows[0]);
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function buscarCobrancaPorGatewayId(
  gatewayId: string,
): Promise<Cobranca | null> {
  return reintentarConexao(async () => {
    const sql = getSqlOwner();
    try {
      const rows = await sql<Record<string, unknown>[]>`
        SELECT *
        FROM cobrancas
        WHERE gateway_id = ${gatewayId}
        LIMIT 1
      `;
      if (rows.length === 0) return null;
      return mapearCobranca(rows[0]);
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function buscarCobrancaPorExternoId(
  externoId: string,
): Promise<Cobranca | null> {
  return reintentarConexao(async () => {
    const sql = getSqlOwner();
    try {
      const rows = await sql<Record<string, unknown>[]>`
        SELECT *
        FROM cobrancas
        WHERE externo_id = ${externoId}
        LIMIT 1
      `;
      if (rows.length === 0) return null;
      return mapearCobranca(rows[0]);
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function buscarCobrancaPorId(
  id: string,
): Promise<Cobranca | null> {
  return reintentarConexao(async () => {
    const sql = getSqlOwner();
    try {
      const rows = await sql<Record<string, unknown>[]>`
        SELECT *
        FROM cobrancas
        WHERE id = ${id}::uuid
        LIMIT 1
      `;
      if (rows.length === 0) return null;
      return mapearCobranca(rows[0]);
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function registrarEventoWebhook(
  id: string,
  tipo: string,
): Promise<boolean> {
  return reintentarConexao(async () => {
    const sql = getSqlOwner();
    try {
      const rows = await sql<{ id: string }[]>`
        INSERT INTO webhook_eventos (id, tipo, recebido_em)
        VALUES (${id}, ${tipo}, now())
        ON CONFLICT (id) DO NOTHING
        RETURNING id
      `;
      return rows.length > 0;
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function marcarEventoProcessado(
  id: string,
  resultado: string,
  erro?: string | null,
): Promise<void> {
  return reintentarConexao(async () => {
    const sql = getSqlOwner();
    try {
      await sql`
        UPDATE webhook_eventos SET
          processado_em = now(),
          resultado = ${resultado},
          erro = ${erro ?? null}
        WHERE id = ${id}
      `;
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function criarPedidoReembolso(
  dados: CriarPedidoReembolsoDados,
): Promise<PedidoReembolso> {
  return reintentarConexao(async () => {
    const sql = getSqlOwner();
    try {
      const rows = await sql<Record<string, unknown>[]>`
        INSERT INTO reembolso_pedidos (
          loja_id,
          cobranca_id,
          motivo,
          status,
          criado_em
        )
        VALUES (
          ${dados.lojaId}::uuid,
          ${dados.cobrancaId}::uuid,
          ${dados.motivo},
          'pendente',
          now()
        )
        RETURNING *
      `;
      return mapearPedidoReembolso(rows[0]);
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function registrarAviso(
  lojaId: string,
  tipo: string,
  referencia: string,
): Promise<boolean> {
  return reintentarConexao(async () => {
    const sql = getSqlOwner();
    try {
      const rows = await sql<{ id: string }[]>`
        INSERT INTO avisos (loja_id, tipo, referencia, criado_em)
        VALUES (${lojaId}::uuid, ${tipo}, ${referencia}, now())
        ON CONFLICT (loja_id, tipo, referencia) DO NOTHING
        RETURNING id
      `;
      return rows.length > 0;
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function gravarEmailSaida(
  dados: GravarEmailSaidaDados,
): Promise<string> {
  return reintentarConexao(async () => {
    const sql = getSqlOwner();
    try {
      const rows = await sql<{ id: string }[]>`
        INSERT INTO emails_saida (
          loja_id,
          para,
          assunto,
          corpo,
          driver,
          criada_em
        )
        VALUES (
          ${dados.lojaId ? sql`${dados.lojaId}::uuid` : null},
          ${dados.para},
          ${dados.assunto},
          ${dados.corpo},
          ${dados.driver ?? null},
          now()
        )
        RETURNING id
      `;
      return rows[0].id;
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function listarAssinaturasParaRotina(
  agora?: Date,
): Promise<Assinatura[]> {
  return reintentarConexao(async () => {
    const sql = getSqlOwner();
    try {
      const rows = await sql<Record<string, unknown>[]>`
        SELECT *
        FROM assinaturas
        WHERE status <> 'cancelada'
        ORDER BY criada_em ASC
      `;
      return rows.map(mapearAssinatura);
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function contarCreditosConsumidos(
  lojaId: string,
): Promise<number> {
  return reintentarConexao(async () => {
    const sql = getSqlOwner();
    try {
      const rows = await sql<{ total: string | number }[]>`
        SELECT COALESCE(SUM(-quantidade), 0) AS total
        FROM creditos_movimentos
        WHERE loja_id = ${lojaId}::uuid
          AND tipo = 'consumo'
      `;
      return Number(rows[0]?.total ?? 0);
    } catch (err) {
      tratarErroPostgres(err);
    }
  });
}

export async function obterEmailDonoLoja(
  lojaId: string,
): Promise<string | null> {
  return reintentarConexao(async () => {
    const sql = getSqlOwner();
    try {
      const rows = await sql<{ email: string }[]>`
        SELECT u.email
        FROM lojas l
        JOIN neon_auth."user" u ON u.id = l.dono_user_id
        WHERE l.id = ${lojaId}::uuid
        LIMIT 1
      `;
      return rows[0]?.email ?? null;
    } catch {
      return null;
    }
  });
}

