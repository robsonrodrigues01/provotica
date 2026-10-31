import crypto from 'node:crypto';
import {
  type AssinaturaCartaoResultado,
  type CobrancaPixResultado,
  type ConsultarCobrancaResultado,
  type CriarAssinaturaCartaoParams,
  type CriarCobrancaPixParams,
  type GarantirClienteParams,
  type GarantirClienteResultado,
  type GatewayPagamento,
  type PlanoId,
  type TipoEventoGateway,
} from './tipos';
import { ABACATEPAY_CHAVE_PUBLICA_WEBHOOK } from './webhook';
import { PLANOS } from '../planos';

export interface GatewaySimuladoOpcoes {
  relogio?: () => Date;
  segredoWebhook?: string;
  webhookSecret?: string;
  chavePublicaWebhook?: string;
  chavePublica?: string;
  baseUrl?: string;
}

interface ClienteSimulado {
  id: string;
  nome: string;
  email: string;
  cpfCnpj?: string;
  celular?: string;
  externoId?: string;
}

interface AssinaturaSimulada {
  id: string;
  clienteId: string;
  planoId: PlanoId;
  status: string;
  externoId?: string;
  checkoutUrl: string;
  canceladaPor?: string;
  criadaEm: Date;
  canceladaEm?: Date;
}

interface CobrancaSimulada {
  id: string;
  clienteId?: string;
  valorCentavos: number;
  expiraEm: Date;
  descricao: string;
  externoId?: string;
  status: string;
  brCode: string;
  brCodeImagemBase64: string;
  criadaEm: Date;
  pagaEm?: Date;
}

export interface EventoSimuladoAssinado {
  corpoCru: string;
  headers: Record<string, string>;
  query: Record<string, string>;
}

const PRECOS_PLANOS: Record<PlanoId, number> = {
  vitrine: PLANOS.vitrine.precoCentavos,
  vitrine_anual: PLANOS.vitrine_anual.precoCentavos,
};

export class GatewaySimulado implements GatewayPagamento {
  private readonly relogio: () => Date;
  readonly segredoWebhook: string;
  readonly chavePublicaWebhook: string;
  private readonly baseUrl: string;

  // Comeca pelo relogio: o banco guarda os ids entre reinicios do servidor e eles sao unicos.
  private contador = Date.now();
  private clientes = new Map<string, ClienteSimulado>();
  private assinaturas = new Map<string, AssinaturaSimulada>();
  private cobrancas = new Map<string, CobrancaSimulada>();
  private idempotenciaAssinatura = new Map<string, string>();
  private idempotenciaCobranca = new Map<string, string>();

  constructor(opcoes: GatewaySimuladoOpcoes = {}) {
    this.relogio = opcoes.relogio ?? (() => new Date());
    this.segredoWebhook = opcoes.segredoWebhook ?? opcoes.webhookSecret ?? 'segredo_simulado_provotica';
    this.chavePublicaWebhook = opcoes.chavePublicaWebhook ?? opcoes.chavePublica ?? ABACATEPAY_CHAVE_PUBLICA_WEBHOOK;
    this.baseUrl = (opcoes.baseUrl ?? 'http://localhost:3000').replace(/\/+$/, '');
  }

  private agora(): Date {
    return this.relogio();
  }

  async garantirCliente(dados: GarantirClienteParams): Promise<GarantirClienteResultado> {
    for (const cliente of this.clientes.values()) {
      if (
        (dados.cpfCnpj && cliente.cpfCnpj === dados.cpfCnpj) ||
        (dados.email && cliente.email.toLowerCase() === dados.email.toLowerCase()) ||
        (dados.externoId && cliente.externoId === dados.externoId)
      ) {
        return { clienteId: cliente.id };
      }
    }

    const id = `cust_sim_${this.contador++}`;
    this.clientes.set(id, {
      id,
      nome: dados.nome,
      email: dados.email,
      cpfCnpj: dados.cpfCnpj,
      celular: dados.celular,
      externoId: dados.externoId,
    });

    return { clienteId: id };
  }

  async garantirProdutosDosPlanos(): Promise<Record<PlanoId, { produtoId: string }>> {
    return {
      vitrine: { produtoId: 'prod_sim_vitrine' },
      vitrine_anual: { produtoId: 'prod_sim_vitrine_anual' },
    };
  }

  async criarAssinaturaCartao(params: CriarAssinaturaCartaoParams): Promise<AssinaturaCartaoResultado> {
    if (params.externoId && this.idempotenciaAssinatura.has(params.externoId)) {
      const idExistente = this.idempotenciaAssinatura.get(params.externoId)!;
      const subExistente = this.assinaturas.get(idExistente);
      if (subExistente) {
        return {
          assinaturaId: subExistente.id,
          checkoutUrl: subExistente.checkoutUrl,
        };
      }
    }

    const id = `bill_sim_${this.contador++}`;
    const checkoutUrl = `${this.baseUrl}/checkout/simulado/${id}`;
    const assinatura: AssinaturaSimulada = {
      id,
      clienteId: params.clienteId,
      planoId: params.planoId,
      status: 'PENDING',
      externoId: params.externoId,
      checkoutUrl,
      criadaEm: this.agora(),
    };

    this.assinaturas.set(id, assinatura);
    if (params.externoId) {
      this.idempotenciaAssinatura.set(params.externoId, id);
    }

    return { assinaturaId: id, checkoutUrl };
  }

  async cancelarAssinatura(assinaturaId: string): Promise<void> {
    const assinatura = this.assinaturas.get(assinaturaId);
    if (assinatura) {
      assinatura.status = 'CANCELLED';
      assinatura.canceladaEm = this.agora();
    }
  }

  async trocarPlanoAssinatura(assinaturaId: string, novoPlanoId: PlanoId): Promise<void> {
    const assinatura = this.assinaturas.get(assinaturaId);
    if (assinatura) {
      assinatura.planoId = novoPlanoId;
    }
  }

  async criarCobrancaPix(params: CriarCobrancaPixParams): Promise<CobrancaPixResultado> {
    if (params.externoId && this.idempotenciaCobranca.has(params.externoId)) {
      const idExistente = this.idempotenciaCobranca.get(params.externoId)!;
      const cobExistente = this.cobrancas.get(idExistente);
      if (cobExistente) {
        return {
          cobrancaId: cobExistente.id,
          brCode: cobExistente.brCode,
          brCodeImagemBase64: cobExistente.brCodeImagemBase64,
          expiraEm: cobExistente.expiraEm,
        };
      }
    }

    const id = `pix_char_sim_${this.contador++}`;
    const expiraEm = new Date(this.agora().getTime() + params.expiraEmSegundos * 1000);
    const brCode = `00020126580014BR.GOV.BCB.PIX0136simulado-${id}5204000053039865802BR5913Provotica6009SAOPAULO62070503***6304ABCD`;
    const brCodeImagemBase64 =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

    const cobranca: CobrancaSimulada = {
      id,
      clienteId: params.clienteId,
      valorCentavos: params.valorCentavos,
      expiraEm,
      descricao: params.descricao,
      externoId: params.externoId,
      status: 'PENDING',
      brCode,
      brCodeImagemBase64,
      criadaEm: this.agora(),
    };

    this.cobrancas.set(id, cobranca);
    if (params.externoId) {
      this.idempotenciaCobranca.set(params.externoId, id);
    }

    return {
      cobrancaId: id,
      brCode,
      brCodeImagemBase64,
      expiraEm,
    };
  }

  async simularPagamentoPix(cobrancaId: string): Promise<void> {
    const cobranca = this.cobrancas.get(cobrancaId);
    if (cobranca) {
      cobranca.status = 'PAID';
      cobranca.pagaEm = this.agora();
    }
  }

  async consultarCobranca(cobrancaId: string): Promise<ConsultarCobrancaResultado> {
    if (cobrancaId.startsWith('bill_')) {
      const sub = this.assinaturas.get(cobrancaId);
      return { status: sub?.status ?? 'PENDING' };
    }

    const cob = this.cobrancas.get(cobrancaId);
    return { status: cob?.status ?? 'PENDING' };
  }

  emitirEvento(tipo: TipoEventoGateway, dados: Record<string, any> = {}): EventoSimuladoAssinado {
    const idEvento = dados.idEvento || `log_sim_${this.contador++}`;
    let eventName = '';
    let dataPayload: Record<string, any> = {};

    switch (tipo) {
      case 'assinatura_ativada': {
        eventName = 'subscription.completed';
        const valor = dados.valorCentavos ?? PLANOS.vitrine.precoCentavos;
        dataPayload = {
          subscription: {
            id: dados.assinaturaId || `subs_sim_${this.contador++}`,
            amount: valor,
            currency: 'BRL',
            method: 'CARD',
            status: 'ACTIVE',
            frequency: 'MONTHLY',
            createdAt: this.agora().toISOString(),
            updatedAt: this.agora().toISOString(),
            canceledAt: null,
            cancelPolicy: null,
            cancelledDueTo: null,
          },
          payment: {
            id: dados.cobrancaId || `char_sim_${this.contador++}`,
            externalId: dados.externoId || null,
            amount: valor,
            status: 'PAID',
            methods: ['CARD'],
            createdAt: this.agora().toISOString(),
          },
          checkout: {
            id: dados.checkoutId || dados.assinaturaId || `bill_sim_${this.contador++}`,
            externalId: dados.externoId || null,
            amount: valor,
            status: 'PAID',
          },
          customer: dados.cliente || {
            id: dados.clienteId || 'cust_sim_1',
            name: dados.nome || 'Cliente Simulado',
            email: dados.email || 'cliente@simulado.com',
            taxId: '123.***.***-**',
          },
          ...dados.extra,
        };
        break;
      }

      case 'assinatura_renovada': {
        eventName = 'subscription.renewed';
        const valor = dados.valorCentavos ?? PLANOS.vitrine.precoCentavos;
        dataPayload = {
          subscription: {
            id: dados.assinaturaId || 'subs_sim_1',
            amount: valor,
            currency: 'BRL',
            method: 'CARD',
            status: 'ACTIVE',
            frequency: 'MONTHLY',
            createdAt: this.agora().toISOString(),
            updatedAt: this.agora().toISOString(),
            canceledAt: null,
            cancelPolicy: null,
            cancelledDueTo: null,
          },
          payment: {
            id: dados.cobrancaId || `char_sim_${this.contador++}`,
            externalId: dados.externoId || null,
            amount: valor,
            status: 'PAID',
            methods: ['CARD'],
            createdAt: this.agora().toISOString(),
          },
          checkout: {
            id: dados.checkoutId || `bill_renew_${this.contador++}`,
            externalId: dados.externoId || null,
            amount: valor,
            status: 'PAID',
          },
          customer: dados.cliente || {
            id: dados.clienteId || 'cust_sim_1',
            name: dados.nome || 'Cliente Simulado',
            email: dados.email || 'cliente@simulado.com',
          },
          ...dados.extra,
        };
        break;
      }

      case 'assinatura_falhou': {
        eventName = 'subscription.payment_failed';
        dataPayload = {
          subscription: {
            id: dados.assinaturaId || 'subs_sim_1',
            amount: dados.valorCentavos ?? PLANOS.vitrine.precoCentavos,
            currency: 'BRL',
            method: 'CARD',
            status: 'ACTIVE',
            frequency: 'MONTHLY',
            retryPolicy: {
              maxRetry: 3,
              retryEvery: 1,
            },
          },
          installmentId: dados.cobrancaId || `intl_sim_${this.contador++}`,
          installmentNumber: dados.parcela ?? 1,
          retryNumber: dados.tentativa ?? 1,
          ...dados.extra,
        };
        break;
      }

      case 'assinatura_cancelada': {
        eventName = 'subscription.cancelled';
        dataPayload = {
          subscription: {
            id: dados.assinaturaId || 'subs_sim_1',
            amount: dados.valorCentavos ?? PLANOS.vitrine.precoCentavos,
            currency: 'BRL',
            method: 'CARD',
            status: 'CANCELLED',
            frequency: 'MONTHLY',
            canceledAt: this.agora().toISOString(),
            cancelPolicy: 'NOW',
            cancelledDueTo: dados.canceladaPor || null,
          },
          customer: dados.cliente || {
            id: dados.clienteId || 'cust_sim_1',
          },
          ...dados.extra,
        };
        break;
      }

      case 'assinatura_plano_alterado': {
        eventName = 'subscription.plan_changed';
        dataPayload = {
          id: `subu_sim_${this.contador++}`,
          subscriptionId: dados.assinaturaId || 'subs_sim_1',
          status: 'PENDING',
          productId: dados.novoProdutoId || 'prod_sim_vitrine',
          quantity: 1,
          newAmount: dados.valorCentavos ?? 29900,
          requestedAt: this.agora().toISOString(),
          ...dados.extra,
        };
        break;
      }

      case 'pix_pago': {
        eventName = 'transparent.completed';
        const valor = dados.valorCentavos ?? PLANOS.vitrine.precoCentavos;
        dataPayload = {
          transparent: {
            id: dados.cobrancaId || `pix_char_sim_${this.contador++}`,
            externalId: dados.externoId || null,
            amount: valor,
            status: 'PAID',
            frequency: 'ONE_TIME',
            createdAt: this.agora().toISOString(),
            updatedAt: this.agora().toISOString(),
            metadata: dados.metadata || (dados.externoId ? { pedidoId: dados.externoId } : {}),
          },
          customer: dados.cliente || {
            id: dados.clienteId || 'cust_sim_1',
            name: dados.nome || 'Cliente Pix',
            email: dados.email || 'pix@teste.com',
            taxId: '123.***.***-**',
          },
          ...dados.extra,
        };
        break;
      }

      case 'pix_reembolsado': {
        eventName = 'transparent.refunded';
        dataPayload = {
          transparent: {
            id: dados.cobrancaId || `pix_char_sim_${this.contador++}`,
            externalId: dados.externoId || null,
            amount: dados.valorCentavos ?? PLANOS.vitrine.precoCentavos,
            status: 'REFUNDED',
          },
          reason: dados.motivo || 'Reembolso solicitado pelo cliente',
          customer: dados.cliente || {
            id: dados.clienteId || 'cust_sim_1',
          },
          ...dados.extra,
        };
        break;
      }

      case 'pagamento_reembolsado': {
        eventName = 'checkout.refunded';
        dataPayload = {
          checkout: {
            id: dados.cobrancaId || `bill_sim_${this.contador++}`,
            externalId: dados.externoId || null,
            amount: dados.valorCentavos ?? PLANOS.vitrine.precoCentavos,
            status: 'PAID',
          },
          reason: dados.motivo || 'Reembolso de checkout',
          customer: dados.cliente || {
            id: dados.clienteId || 'cust_sim_1',
          },
          ...dados.extra,
        };
        break;
      }

      default: {
        eventName = dados.event || 'payout.completed';
        dataPayload = dados.data || {};
        break;
      }
    }

    const payload = {
      id: idEvento,
      event: eventName,
      apiVersion: 2,
      devMode: true,
      data: dataPayload,
    };

    const corpoCru = JSON.stringify(payload);
    const signature = crypto
      .createHmac('sha256', this.chavePublicaWebhook)
      .update(Buffer.from(corpoCru, 'utf8'))
      .digest('base64');

    return {
      corpoCru,
      headers: {
        'content-type': 'application/json',
        'x-webhook-signature': signature,
      },
      query: {
        webhookSecret: this.segredoWebhook,
      },
    };
  }

  simularFalhaDeCartao(assinaturaId: string): EventoSimuladoAssinado {
    const sub = this.assinaturas.get(assinaturaId);
    if (sub) {
      sub.status = 'CANCELLED';
      sub.canceladaPor = 'max_payment_retries_exceeded';
    }
    const valorCentavos = sub ? PRECOS_PLANOS[sub.planoId] : PLANOS.vitrine.precoCentavos;
    return this.emitirEvento('assinatura_cancelada', {
      assinaturaId,
      canceladaPor: 'max_payment_retries_exceeded',
      valorCentavos,
      externoId: sub?.externoId,
    });
  }

  simularRenovacao(assinaturaId: string): EventoSimuladoAssinado {
    const sub = this.assinaturas.get(assinaturaId);
    const valorCentavos = sub ? PRECOS_PLANOS[sub.planoId] : PLANOS.vitrine.precoCentavos;
    return this.emitirEvento('assinatura_renovada', {
      assinaturaId,
      valorCentavos,
      externoId: sub?.externoId,
    });
  }
}
