// packages/billing/src/servicos/creditos.ts
// Servicos de debitar, devolver, saldo, extrato e expiracao de creditos

import type {
  MovimentoCredito,
  SaldoCreditos,
} from "../tipos";
import type {
  DebitarCreditosParams,
  DebitoResultado,
  Dependencias,
  DevolverCreditosParams,
} from "./deps";

export async function debitarCreditos(
  deps: Dependencias,
  params: DebitarCreditosParams
): Promise<DebitoResultado> {
  return deps.repo.debitarCreditos(params);
}

export async function devolverCreditos(
  deps: Dependencias,
  params: DevolverCreditosParams
): Promise<boolean> {
  return deps.repo.devolverCreditos(params);
}

export async function saldoLoja(
  deps: Dependencias,
  lojaId: string
): Promise<SaldoCreditos> {
  return deps.repo.saldoDaLoja(lojaId);
}

export async function extratoLoja(
  deps: Dependencias,
  lojaId: string,
  opcoes?: { limite?: number; antesDeId?: number | string }
): Promise<MovimentoCredito[]> {
  return deps.repo.extratoDaLoja(lojaId, opcoes);
}

export async function expirarCreditos(
  deps: Dependencias,
  agoraParam?: Date
): Promise<number> {
  const agora = agoraParam ?? deps.agora();
  return deps.repo.expirarCreditosVencidos(agora);
}
