import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { processarWebhook } from '@provotica/billing';
import { obterDependenciasBilling, ehModoTeste } from '@/lib/billing';
import { lojaDaSessao } from '@/lib/loja-da-sessao';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  if (!ehModoTeste()) {
    return NextResponse.json({ erro: 'nao_disponivel' }, { status: 404 });
  }

  const sessaoLoja = await lojaDaSessao();
  if (!sessaoLoja.ok) {
    return sessaoLoja.resposta;
  }

  try {
    const corpo = await request.json();
    const cobrancaId = corpo.cobrancaId || corpo.id;

    if (!cobrancaId) {
      return NextResponse.json(
        { erro: 'cobranca_id_obrigatorio' },
        { status: 400 }
      );
    }

    const deps = obterDependenciasBilling();
    const cobranca = await deps.repo.buscarCobrancaPorId(cobrancaId);

    if (!cobranca || cobranca.lojaId !== sessaoLoja.loja.id) {
      return NextResponse.json(
        { erro: 'cobranca_nao_encontrada' },
        { status: 404 }
      );
    }

    if (cobranca.status === 'paga') {
      return NextResponse.json({ sucesso: true, cobranca });
    }
    const gatewayId = cobranca.gatewayId || cobranca.id;
    await deps.gateway.simularPagamentoPix(gatewayId);

    // Consulta status atualizado no gateway para reconciliar
    const consultaGw = await deps.gateway.consultarCobranca(gatewayId);
    if (consultaGw.status !== 'PAID') {
      return NextResponse.json({ erro: 'pagamento_nao_confirmado' }, { status: 409 });
    }

    // Envia evento sintetico de reconciliacao para o MESMO processarWebhook
    const idEvento = `sim_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const payloadEvento = {
      id: idEvento,
      event: 'transparent.completed',
      apiVersion: 2,
      devMode: true,
      data: {
        id: gatewayId,
        status: 'PAID',
        amount: cobranca.valorCentavos,
        paidAt: new Date().toISOString(),
      },
    };

    const corpoCru = JSON.stringify(payloadEvento);
    const segredo = deps.webhookSecret || process.env.ABACATEPAY_WEBHOOK_SECRET || 'segredo-de-teste';
    const chavePublica =
      deps.chavePublicaWebhook ||
      process.env.ABACATEPAY_PUBLIC_KEY ||
      't9dXRhHHo3yDEj5pVDYz0frf7q6bMKyMRmxxCPIPp3RCplBfXRxqlC6ZpiWmOqj4L63qEaeUOtrCI8P0VMUgo6iIga2ri9ogaHFs0WIIywSMg0q7RmBfybe1E5XJcfC4IW3alNqym0tXoAKkzvfEjZxV6bE0oG2zJrNNYmUCKZyV0KZ3JS8Votf9EAWWYdiDkMkpbMdPggfh1EqHlVkMiTady6jOR3hyzGEHrIz2Ret0xHKMbiqkr9HS1JhNHDX9';

    const assinaturaHmac = crypto
      .createHmac('sha256', chavePublica)
      .update(Buffer.from(corpoCru, 'utf-8'))
      .digest('base64');

    const searchParams = new URLSearchParams();
    searchParams.set('webhookSecret', segredo);

    const resultado = await processarWebhook(deps, {
      corpoCru,
      headers: {
        'x-webhook-signature': assinaturaHmac,
        'content-type': 'application/json',
      },
      query: searchParams,
    });

    const cobrancaAtualizada = await deps.repo.buscarCobrancaPorId(cobrancaId);
    if (resultado.status !== 200 || cobrancaAtualizada?.status !== 'paga') {
      return NextResponse.json({ erro: 'pagamento_nao_confirmado' }, { status: 409 });
    }

    return NextResponse.json(
      {
        sucesso: true,
        cobranca: cobrancaAtualizada,
      },
      { status: 200 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { erro: 'erro_simular_pagamento', mensagem: err?.message || String(err) },
      { status: 500 }
    );
  }
}
