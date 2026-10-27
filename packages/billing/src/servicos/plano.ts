// packages/billing/src/servicos/plano.ts
// Servicos de troca de plano, compra de packs, solicitacao de reembolso e estado do plano

import { PLANOS, precoPack, type PlanoId } from "../planos";
import {
  TEXTO_POLITICA_REEMBOLSO,
  acessoDaAssinatura,
  elegivelReembolso,
  validarTrocaDePlano,
} from "../dominio";
import type {
  AcessoLoja,
  Assinatura,
  Cobranca,
  PedidoReembolso,
  SaldoCreditos,
  StatusAssinatura,
} from "../tipos";
import type { Dependencias } from "./deps";

export async function trocarPlano(
  deps: Dependencias,
  lojaId: string,
  novoPlanoId: PlanoId
): Promise<Assinatura> {
  const assinatura = await deps.repo.assinaturaDaLoja(lojaId);
  if (!assinatura) {
    throw new Error("Assinatura não encontrada para a loja.");
  }

  const produtosDaLoja = await deps.repo.contarProdutos(lojaId);
  const validacao = validarTrocaDePlano({
    planoAtual: assinatura.planoId,
    planoNovo: novoPlanoId,
    produtosDaLoja,
  });

  if (!validacao.ok) {
    throw new Error(validacao.motivo || "Troca de plano inválida.");
  }

  // Se cartao e houver assinatura no gateway, agenda a troca no gateway
  if (
    assinatura.formaPagamento === "cartao" &&
    assinatura.gatewayAssinaturaId
  ) {
    try {
      await deps.gateway.trocarPlanoAssinatura(
        assinatura.gatewayAssinaturaId,
        novoPlanoId
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`Falha ao trocar plano no gateway: ${msg}`);
    }
  }

  // No banco, a alteracao e agendada para o proximo ciclo via planoPendenteId
  const atualizada = await deps.repo.atualizarAssinatura(lojaId, {
    planoPendenteId: novoPlanoId,
  });

  if (!atualizada) {
    throw new Error("Falha ao registrar troca de plano pendente.");
  }

  return atualizada;
}

export interface ComprarPackParams {
  lojaId: string;
  quantidade: number;
  forma: "pix" | "cartao";
}

export async function comprarPack(
  deps: Dependencias,
  params: ComprarPackParams
): Promise<Cobranca> {
  const { lojaId, quantidade, forma } = params;

  const precoCentavos = precoPack(quantidade);

  if (forma === "cartao") {
    throw new Error(
      "Packs de créditos por cartão estarão disponíveis em breve. Por favor, utilize Pix para liberação imediata."
    );
  }

  const expiraEmSegundos = 3 * 24 * 60 * 60; // 3 dias
  const externoId = `pack_${lojaId}_${Date.now()}`;

  const cobrancaPix = await deps.gateway.criarCobrancaPix({
    valorCentavos: precoCentavos,
    expiraEmSegundos,
    descricao: `Pack de ${quantidade} créditos - Provótica`,
    externoId,
  });

  const gravada = await deps.repo.registrarCobranca({
    lojaId,
    tipo: "pack",
    gatewayId: cobrancaPix.cobrancaId,
    valorCentavos: precoCentavos,
    status: "pendente",
    expiraEm: cobrancaPix.expiraEm,
    packQtd: quantidade,
    brCode: cobrancaPix.brCode,
    brCodeImagem: cobrancaPix.brCodeImagemBase64,
    externoId,
  });

  return gravada;
}

export async function pedirReembolso(
  deps: Dependencias,
  lojaId: string,
  motivo: string
): Promise<PedidoReembolso> {
  const assinatura = await deps.repo.assinaturaDaLoja(lojaId);
  if (!assinatura) {
    throw new Error("Assinatura não encontrada.");
  }

  if (assinatura.status === "cancelada") {
    throw new Error("Assinatura cancelada não é elegível para reembolso.");
  }

  const cobrancas = await deps.repo.cobrancasDaLoja(lojaId);
  const primeiraCobrancaPaga = cobrancas.find(
    (c) =>
      (c.tipo === "assinatura" || c.tipo === "mensalidade_pix") &&
      c.status === "paga"
  );

  if (!primeiraCobrancaPaga) {
    throw new Error("Nenhuma cobrança paga encontrada para reembolso.");
  }

  const creditosCompradosConsumidos = await deps.repo.contarCreditosCompradosConsumidos(lojaId);

  const checagem = elegivelReembolso({
    primeiraCobrancaPagaEm:
      assinatura.primeiraCobrancaPagaEm ?? primeiraCobrancaPaga.pagaEm,
    agora: deps.agora(),
    creditosCompradosConsumidos,
  });

  if (!checagem.elegivel) {
    throw new Error(checagem.motivo || "Não elegível para reembolso.");
  }

  // Registra o pedido na fila interna para analise manual (nunca chama o gateway)
  const pedido = await deps.repo.criarPedidoReembolso({
    lojaId,
    cobrancaId: primeiraCobrancaPaga.id,
    motivo,
  });

  return pedido;
}

export interface EstadoDoPlanoResultado {
  assinatura: Assinatura | null;
  planoId: PlanoId | null;
  status: StatusAssinatura;
  acesso: AcessoLoja;
  proximaCobrancaEm: Date | string | null;
  saldo: SaldoCreditos;
  cobrancas: Cobranca[];
  pedidosReembolso: PedidoReembolso[];
  produtosDaLoja: number;
  reembolsoElegivel: boolean;
  textoPoliticaReembolso: string;
}

export async function estadoDoPlano(
  deps: Dependencias,
  lojaId: string
): Promise<EstadoDoPlanoResultado> {
  const agora = deps.agora();
  const assinatura = await deps.repo.assinaturaDaLoja(lojaId);
  const saldo = await deps.repo.saldoDaLoja(lojaId);
  const cobrancas = await deps.repo.cobrancasDaLoja(lojaId);
  const pedidosReembolso = await deps.repo.pedidosReembolsoDaLoja(lojaId);
  const produtosDaLoja = await deps.repo.contarProdutos(lojaId);

  const acesso = acessoDaAssinatura(assinatura, agora);

  let reembolsoElegivel = false;
  if (assinatura && assinatura.primeiraCobrancaPagaEm) {
    const creditosCompradosConsumidos = await deps.repo.contarCreditosCompradosConsumidos(lojaId);
    reembolsoElegivel = elegivelReembolso({
      primeiraCobrancaPagaEm: assinatura.primeiraCobrancaPagaEm,
      agora,
      creditosCompradosConsumidos,
    }).elegivel;
  }

  return {
    assinatura,
    planoId: (assinatura?.planoId as PlanoId) ?? null,
    status: assinatura?.status ?? "aguardando_pagamento",
    acesso,
    proximaCobrancaEm:
      assinatura?.proximaCobrancaEm ?? assinatura?.periodoFim ?? null,
    saldo,
    cobrancas,
    pedidosReembolso,
    produtosDaLoja,
    reembolsoElegivel,
    textoPoliticaReembolso: TEXTO_POLITICA_REEMBOLSO,
  };
}
