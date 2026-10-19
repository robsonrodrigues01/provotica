// packages/billing/src/servicos/atraso.ts
// Rotina de identificacao de atraso para Pix mensal vencido sem pagamento

import { foraDoArEm } from "@provotica/shared";
import { atrasoAviso } from "../mensagens";
import type { Dependencias } from "./deps";

export interface ResultadoRotinaAtraso {
  marcadasEmAtraso: number;
}

export async function rotinaAtraso(
  deps: Dependencias,
  agoraParam?: Date
): Promise<ResultadoRotinaAtraso> {
  const agora = agoraParam ?? deps.agora();
  const assinaturas = await deps.repo.listarAssinaturasParaRotina(agora);

  let marcadasEmAtraso = 0;

  for (const assinatura of assinaturas) {
    // Atraso via rotina aplica-se a Pix; cartao entra em atraso via webhook
    if (assinatura.status !== "ativa" || assinatura.formaPagamento !== "pix") {
      continue;
    }

    if (!assinatura.periodoFim) {
      continue;
    }

    const dataFim =
      assinatura.periodoFim instanceof Date
        ? assinatura.periodoFim
        : new Date(assinatura.periodoFim);

    // Se o periodo ainda nao venceu, esta em dia
    if (agora.getTime() <= dataFim.getTime()) {
      continue;
    }

    // Verifica se ha alguma cobranca paga recente para este ciclo
    const cobrancas = await deps.repo.cobrancasDaLoja(assinatura.lojaId);
    const cobrancaPagaNoCiclo = cobrancas.some((c) => {
      if (c.tipo !== "mensalidade_pix" && c.tipo !== "assinatura") return false;
      if (c.status !== "paga") return false;
      if (!c.pagaEm) return false;
      const dataPaga = c.pagaEm instanceof Date ? c.pagaEm : new Date(c.pagaEm);
      return dataPaga.getTime() >= dataFim.getTime() - 7 * 24 * 60 * 60 * 1000;
    });

    if (cobrancaPagaNoCiclo) {
      continue;
    }

    // Periodo vencido sem pagamento => status em_atraso
    const atrasoDesde = dataFim;
    const dataForaDoAr = foraDoArEm(atrasoDesde, deps.calendario, 3);

    await deps.repo.atualizarAssinatura(assinatura.lojaId, {
      status: "em_atraso",
      atrasoDesde,
      foraDoArEm: dataForaDoAr,
    });

    const dataFimISO = dataFim.toISOString().slice(0, 10);
    const ref = `atraso_pix_${assinatura.id}_${dataFimISO}`;
    const msg = atrasoAviso({ foraDoArEm: dataForaDoAr });

    await deps.notificador.enviarEmail({
      lojaId: assinatura.lojaId,
      ...msg,
      tipo: "atraso_pix",
      referencia: ref,
    });

    marcadasEmAtraso++;
  }

  return { marcadasEmAtraso };
}
