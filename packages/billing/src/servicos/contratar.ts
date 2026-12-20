// packages/billing/src/servicos/contratar.ts
// Servico de contratacao inicial de assinatura (Cartao ou Pix)

import { PLANOS, precoAssinatura, type PlanoId } from "../planos";
import type { Cobranca } from "../tipos";
import type { Dependencias } from "./deps";

export interface DadosCliente {
  nome: string;
  email: string;
  cpfCnpj?: string;
  celular?: string;
}

export interface ContratarAssinaturaParams {
  lojaId: string;
  planoId: PlanoId;
  forma: "cartao" | "pix";
  cliente: DadosCliente;
  lojasAtivas?: number;
}

export type ContratarAssinaturaResultado =
  | {
      tipo: "cartao";
      checkoutUrl: string;
      assinaturaId?: string;
    }
  | {
      tipo: "pix";
      cobranca: Cobranca;
    };

export async function contratarAssinatura(
  deps: Dependencias,
  params: ContratarAssinaturaParams
): Promise<ContratarAssinaturaResultado> {
  const { lojaId, planoId, forma, cliente, lojasAtivas = 1 } = params;

  const plano = PLANOS[planoId];
  if (!plano) {
    throw new Error(`Plano '${planoId}' desconhecido.`);
  }

  // 1. Garante cliente no gateway
  const clienteResultado = await deps.gateway.garantirCliente({
    nome: cliente.nome,
    email: cliente.email,
    cpfCnpj: cliente.cpfCnpj,
    celular: cliente.celular,
    externoId: lojaId,
  });

  const clienteId = clienteResultado.clienteId;

  if (forma === "cartao") {
    // 2. Fluxo cartao: cria assinatura no gateway com checkout hospedado
    const retornoUrl = `${deps.appUrl}/painel/plano-e-cobranca`;
    const concluidoUrl = `${deps.appUrl}/painel/plano-e-cobranca?status=concluido`;

    const assinaturaCartao = await deps.gateway.criarAssinaturaCartao({
      clienteId,
      planoId,
      retornoUrl,
      concluidoUrl,
      externoId: lojaId,
    });

    // Registra assinatura como aguardando_pagamento
    await deps.repo.salvarAssinatura({
      lojaId,
      planoId,
      formaPagamento: "cartao",
      status: "aguardando_pagamento",
      gatewayAssinaturaId: assinaturaCartao.assinaturaId,
      gatewayClienteId: clienteId,
      cancelarNoFimDoCiclo: false,
      creditosPlanoEntregues: false,
    });

    return {
      tipo: "cartao",
      checkoutUrl: assinaturaCartao.checkoutUrl,
      assinaturaId: assinaturaCartao.assinaturaId,
    };
  }

  // 3. Fluxo Pix: gera cobranca inicial avulsa com prazo adequado (com desconto multi-loja quando >= 2 lojas)
  const expiraEmSegundos = 3 * 24 * 60 * 60; // 3 dias (259200 s)
  const externoId = `pix_ini_${lojaId}_${Date.now()}`;
  const valorCentavos = precoAssinatura({ planoId, lojas: Math.max(1, lojasAtivas) });

  const cobrancaPix = await deps.gateway.criarCobrancaPix({
    clienteId,
    valorCentavos,
    expiraEmSegundos,
    descricao:
      lojasAtivas >= 2
        ? `Assinatura Provótica - Plano ${plano.nome} (${lojasAtivas} lojas, 10% off)`
        : `Assinatura Provótica - Plano ${plano.nome}`,
    externoId,
  });

  // Registra assinatura como aguardando_pagamento
  await deps.repo.salvarAssinatura({
    lojaId,
    planoId,
    formaPagamento: "pix",
    status: "aguardando_pagamento",
    gatewayClienteId: clienteId,
    cancelarNoFimDoCiclo: false,
    creditosPlanoEntregues: false,
  });

  // Registra cobranca pendente no banco
  const cobrancaGravada = await deps.repo.registrarCobranca({
    lojaId,
    tipo: "assinatura",
    gatewayId: cobrancaPix.cobrancaId,
    valorCentavos,
    status: "pendente",
    expiraEm: cobrancaPix.expiraEm,
    planoId,
    brCode: cobrancaPix.brCode,
    brCodeImagem: cobrancaPix.brCodeImagemBase64,
    externoId,
  });

  return {
    tipo: "pix",
    cobranca: cobrancaGravada,
  };
}
