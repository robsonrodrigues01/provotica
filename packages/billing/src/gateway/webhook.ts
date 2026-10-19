import crypto from 'node:crypto';
import type { EventoGateway, VerificarWebhookParams, VerificarWebhookResultado } from './tipos';

// Chave publica estatica oficial obtida da documentacao da AbacatePay em https://docs.abacatepay.com/pages/webhooks/security
export const ABACATEPAY_CHAVE_PUBLICA_WEBHOOK =
  't9dXRhHHo3yDEj5pVDYz0frf7q6bMKyMRmxxCPIPp3RCplBfXRxqlC6ZpiWmOqj4L63qEaeUOtrCI8P0VMUgo6iIga2ri9ogaHFs0WIIywSMg0q7RmBfybe1E5XJcfC4IW3alNqym0tXoAKkzvfEjZxV6bE0oG2zJrNNYmUCKZyV0KZ3JS8Votf9EAWWYdiDkMkpbMdPggfh1EqHlVkMiTady6jOR3hyzGEHrIz2Ret0xHKMbiqkr9HS1JhNHDX9';

function extrairHeader(
  headers: Record<string, string | string[] | undefined>,
  nome: string
): string | undefined {
  const nomeMinusculo = nome.toLowerCase();
  for (const [chave, valor] of Object.entries(headers)) {
    if (chave.toLowerCase() === nomeMinusculo) {
      return Array.isArray(valor) ? valor[0] : valor;
    }
  }
  return undefined;
}

function extrairQuery(
  query: Record<string, string | string[] | undefined> | URLSearchParams,
  nome: string
): string | undefined {
  if (query instanceof URLSearchParams) {
    return query.get(nome) ?? undefined;
  }
  const valor = query[nome];
  return Array.isArray(valor) ? valor[0] : valor;
}

export function verificarWebhook(params: VerificarWebhookParams): VerificarWebhookResultado {
  const { corpoCru, headers, query, segredo, chavePublica } = params;

  if (!segredo) {
    return { ok: false, motivo: 'segredo_configurado_ausente' };
  }

  const secretQuery = extrairQuery(query, 'webhookSecret');
  if (!secretQuery) {
    return { ok: false, motivo: 'webhook_secret_ausente' };
  }

  const bufQuery = Buffer.from(secretQuery, 'utf8');
  const bufSegredo = Buffer.from(segredo, 'utf8');
  if (bufQuery.length !== bufSegredo.length || !crypto.timingSafeEqual(bufQuery, bufSegredo)) {
    return { ok: false, motivo: 'webhook_secret_invalido' };
  }

  const signatureHeader = extrairHeader(headers, 'x-webhook-signature');
  if (!signatureHeader) {
    return { ok: false, motivo: 'assinatura_ausente' };
  }

  const chaveHmac = chavePublica || ABACATEPAY_CHAVE_PUBLICA_WEBHOOK;
  const signatureEsperada = crypto
    .createHmac('sha256', chaveHmac)
    .update(Buffer.from(corpoCru, 'utf8'))
    .digest('base64');

  const bufEsperada = Buffer.from(signatureEsperada, 'utf8');
  const bufRecebida = Buffer.from(signatureHeader, 'utf8');

  if (bufEsperada.length !== bufRecebida.length || !crypto.timingSafeEqual(bufEsperada, bufRecebida)) {
    return { ok: false, motivo: 'assinatura_invalida' };
  }

  return { ok: true };
}

export function interpretarEvento(json: any): EventoGateway {
  if (!json || typeof json !== 'object') {
    return {
      idEvento: 'desconhecido',
      tipo: 'ignorado',
      bruto: json,
    };
  }

  const idEvento = typeof json.id === 'string' ? json.id : 'desconhecido';
  const event = json.event;
  const data = json.data || {};

  switch (event) {
    case 'subscription.completed': {
      return {
        idEvento,
        tipo: 'assinatura_ativada',
        assinaturaId: data.subscription?.id || data.subscriptionId || data.id,
        cobrancaId: data.payment?.id || data.checkout?.id || data.metadata?.cobrancaId || data.cobrancaId,
        externoId: data.payment?.externalId || data.checkout?.externalId || data.metadata?.externoId || data.metadata?.lojaId || data.externalId,
        valorCentavos: data.payment?.amount ?? data.subscription?.amount ?? data.amount,
        bruto: json,
      };
    }

    case 'subscription.renewed': {
      return {
        idEvento,
        tipo: 'assinatura_renovada',
        assinaturaId: data.subscription?.id || data.subscriptionId || data.id,
        cobrancaId: data.payment?.id || data.checkout?.id || data.metadata?.cobrancaId || data.cobrancaId,
        externoId: data.payment?.externalId || data.checkout?.externalId || data.metadata?.externoId || data.metadata?.lojaId || data.externalId,
        valorCentavos: data.payment?.amount ?? data.subscription?.amount ?? data.amount,
        bruto: json,
      };
    }

    case 'subscription.payment_failed': {
      return {
        idEvento,
        tipo: 'assinatura_falhou',
        assinaturaId: data.subscription?.id || data.subscriptionId || data.id,
        cobrancaId: data.installmentId || data.cobrancaId || data.metadata?.cobrancaId,
        valorCentavos: data.subscription?.amount ?? data.amount,
        motivo: data.retryNumber != null ? `tentativa_${data.retryNumber}` : undefined,
        bruto: json,
      };
    }

    case 'subscription.cancelled': {
      return {
        idEvento,
        tipo: 'assinatura_cancelada',
        assinaturaId: data.subscription?.id || data.subscriptionId || data.id,
        cobrancaId: data.payment?.id || data.checkout?.id || data.metadata?.cobrancaId || data.cobrancaId,
        externoId: data.payment?.externalId || data.checkout?.externalId || data.metadata?.externoId || data.metadata?.lojaId || data.externalId,
        valorCentavos: data.subscription?.amount ?? data.amount,
        canceladaPor: data.subscription?.cancelledDueTo || data.cancelledDueTo || undefined,
        motivo: data.subscription?.cancelPolicy || data.cancelPolicy || undefined,
        bruto: json,
      };
    }

    case 'subscription.plan_changed': {
      return {
        idEvento,
        tipo: 'assinatura_plano_alterado',
        assinaturaId: data.subscriptionId || data.subscription?.id || data.id,
        valorCentavos: data.newAmount,
        bruto: json,
      };
    }

    case 'transparent.completed': {
      return {
        idEvento,
        tipo: 'pix_pago',
        cobrancaId: data.transparent?.id || data.id || data.metadata?.cobrancaId || data.cobrancaId,
        externoId:
          data.transparent?.externalId ||
          data.transparent?.metadata?.pedidoId ||
          data.transparent?.metadata?.externoId ||
          data.metadata?.externoId ||
          data.metadata?.pedidoId ||
          data.metadata?.lojaId ||
          data.externalId,
        valorCentavos: data.transparent?.amount ?? data.amount,
        bruto: json,
      };
    }

    case 'transparent.refunded': {
      return {
        idEvento,
        tipo: 'pix_reembolsado',
        cobrancaId: data.transparent?.id,
        externoId: data.transparent?.externalId,
        valorCentavos: data.transparent?.amount,
        motivo: data.reason,
        bruto: json,
      };
    }

    case 'checkout.refunded': {
      return {
        idEvento,
        tipo: 'pagamento_reembolsado',
        cobrancaId: data.checkout?.id,
        externoId: data.checkout?.externalId,
        valorCentavos: data.checkout?.amount,
        motivo: data.reason,
        bruto: json,
      };
    }

    default: {
      return {
        idEvento,
        tipo: 'ignorado',
        bruto: json,
      };
    }
  }
}
