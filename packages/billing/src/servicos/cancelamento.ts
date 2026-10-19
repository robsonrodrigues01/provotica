// packages/billing/src/servicos/cancelamento.ts
// Solicitacao de cancelamento agendado, reativacao e aplicacao no fim do ciclo

import { cancelamentoAgendado } from "../mensagens";
import type { Assinatura } from "../tipos";
import type { Dependencias } from "./deps";

export async function solicitarCancelamento(
  deps: Dependencias,
  lojaId: string
): Promise<Assinatura> {
  const assinatura = await deps.repo.assinaturaDaLoja(lojaId);
  if (!assinatura) {
    throw new Error("Assinatura não encontrada para a loja.");
  }

  if (assinatura.status === "cancelada") {
    throw new Error("A assinatura já está cancelada.");
  }

  const atualizada = await deps.repo.atualizarAssinatura(lojaId, {
    cancelarNoFimDoCiclo: true,
    status: "cancelamento_agendado",
  });

  if (!atualizada) {
    throw new Error("Falha ao atualizar assinatura para cancelamento agendado.");
  }

  if (assinatura.periodoFim) {
    const dataFim =
      assinatura.periodoFim instanceof Date
        ? assinatura.periodoFim
        : new Date(assinatura.periodoFim);
    const msg = cancelamentoAgendado({ fim: dataFim });
    await deps.notificador.enviarEmail({
      lojaId,
      ...msg,
      tipo: "cancelamento_agendado",
      referencia: `agendamento:${assinatura.id}`,
    });
  }

  return atualizada;
}

export async function reativarAssinatura(
  deps: Dependencias,
  lojaId: string
): Promise<Assinatura> {
  const assinatura = await deps.repo.assinaturaDaLoja(lojaId);
  if (!assinatura) {
    throw new Error("Assinatura não encontrada para a loja.");
  }

  if (assinatura.status !== "cancelamento_agendado") {
    throw new Error("Apenas assinaturas com cancelamento agendado podem ser reativadas.");
  }

  const atualizada = await deps.repo.atualizarAssinatura(lojaId, {
    cancelarNoFimDoCiclo: false,
    status: "ativa",
  });

  if (!atualizada) {
    throw new Error("Falha ao reativar assinatura.");
  }

  return atualizada;
}

export interface ResultadoCancelamentosVencidos {
  canceladas: number;
}

export async function aplicarCancelamentosVencidos(
  deps: Dependencias,
  agoraParam?: Date
): Promise<ResultadoCancelamentosVencidos> {
  const agora = agoraParam ?? deps.agora();
  const assinaturas = await deps.repo.listarAssinaturasParaRotina(agora);

  let canceladas = 0;

  for (const assinatura of assinaturas) {
    const agendada =
      assinatura.cancelarNoFimDoCiclo ||
      assinatura.status === "cancelamento_agendado";

    if (!agendada || assinatura.status === "cancelada") {
      continue;
    }

    if (!assinatura.periodoFim) {
      continue;
    }

    const dataFim =
      assinatura.periodoFim instanceof Date
        ? assinatura.periodoFim
        : new Date(assinatura.periodoFim);

    // Se ainda nao atingiu o fim do ciclo pago, o acesso continua
    if (agora.getTime() < dataFim.getTime()) {
      continue;
    }

    // Se for cartao e houver ID de assinatura no gateway, cancela la
    if (
      assinatura.formaPagamento === "cartao" &&
      assinatura.gatewayAssinaturaId
    ) {
      try {
        await deps.gateway.cancelarAssinatura(assinatura.gatewayAssinaturaId);
      } catch {
        // Segue mesmo se o gateway ja cancelou antes
      }
    }

    // Atualiza status para cancelada
    await deps.repo.atualizarAssinatura(assinatura.lojaId, {
      status: "cancelada",
      canceladaEm: agora,
      cancelarNoFimDoCiclo: false,
    });

    // Encerra creditos do plano (perdidos) e define expiracao de 12 meses nos packs
    await deps.repo.encerrarCreditosDoPlano(
      assinatura.lojaId,
      `cancelamento:${assinatura.id}`
    );

    canceladas++;
  }

  return { canceladas };
}
