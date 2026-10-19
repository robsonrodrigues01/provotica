// packages/billing/src/servicos/pix-mensal.ts
// Rotina diaria para gerar cobranca Pix mensal 5 dias antes do vencimento

import { PLANOS, type PlanoId } from "../planos";
import { dataGerarPix } from "../dominio";
import { pixChegou } from "../mensagens";
import type { Dependencias } from "./deps";

export interface ResultadoPixMensal {
  geradas: number;
}

export async function gerarPixMensal(
  deps: Dependencias,
  agoraParam?: Date
): Promise<ResultadoPixMensal> {
  const agora = agoraParam ?? deps.agora();
  const assinaturas = await deps.repo.listarAssinaturasParaRotina(agora);

  let geradas = 0;

  for (const assinatura of assinaturas) {
    // Apenas assinaturas ativas pagas por Pix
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

    const dataDisparo = dataGerarPix(dataFim);

    // Dispara a partir de 5 dias antes do periodoFim
    if (agora.getTime() < dataDisparo.getTime()) {
      continue;
    }

    const dataFimISO = dataFim.toISOString().slice(0, 10);
    const cicloRef = `pix_ciclo_${assinatura.id}_${dataFimISO}`;

    // Idempotencia: verifica se ja existe cobranca para o ciclo
    const cobrancaExistente = await deps.repo.buscarCobrancaPorExternoId(cicloRef);
    if (cobrancaExistente) {
      continue;
    }

    const plano = PLANOS[assinatura.planoId as PlanoId];
    if (!plano) {
      continue;
    }

    // 3 dias de validade (259200 s)
    const expiraEmSegundos = 3 * 24 * 60 * 60;

    const cobrancaPix = await deps.gateway.criarCobrancaPix({
      clienteId: assinatura.gatewayClienteId ?? undefined,
      valorCentavos: plano.precoCentavos,
      expiraEmSegundos,
      descricao: `Mensalidade Provótica - Plano ${plano.nome}`,
      externoId: cicloRef,
    });

    await deps.repo.registrarCobranca({
      lojaId: assinatura.lojaId,
      tipo: "mensalidade_pix",
      gatewayId: cobrancaPix.cobrancaId,
      valorCentavos: plano.precoCentavos,
      status: "pendente",
      vencimentoEm: dataFim,
      expiraEm: cobrancaPix.expiraEm,
      planoId: assinatura.planoId,
      brCode: cobrancaPix.brCode,
      brCodeImagem: cobrancaPix.brCodeImagemBase64,
      externoId: cicloRef,
    });

    const linkPagamento = `${deps.appUrl}/painel/plano-e-cobranca`;
    const msg = pixChegou({
      plano: plano.nome,
      valor: plano.precoCentavos,
      vencimento: dataFim,
      linkPagamento,
    });

    await deps.notificador.enviarEmail({
      lojaId: assinatura.lojaId,
      ...msg,
      tipo: "pix_mensal_chegou",
      referencia: cicloRef,
    });

    geradas++;
  }

  return { geradas };
}
