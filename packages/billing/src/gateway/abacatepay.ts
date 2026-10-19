import {
  ErroGateway,
  type AssinaturaCartaoResultado,
  type CobrancaPixResultado,
  type ConsultarCobrancaResultado,
  type CriarAssinaturaCartaoParams,
  type CriarCobrancaPixParams,
  type GarantirClienteParams,
  type GarantirClienteResultado,
  type GatewayPagamento,
  type PlanoId,
} from './tipos';

export interface GatewayAbacatePayOpcoes {
  apiKey?: string;
  baseUrl?: string;
  permitirProducao?: boolean;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

const PLANOS_CONFIG: Record<PlanoId, { nome: string; precoCentavos: number }> = {
  essencial: { nome: 'Essencial', precoCentavos: 19900 },
  profissional: { nome: 'Profissional', precoCentavos: 29900 },
  rede: { nome: 'Rede', precoCentavos: 49900 },
  ilimitado: { nome: 'Ilimitado', precoCentavos: 79900 },
};

export class GatewayAbacatePay implements GatewayPagamento {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly permitirProducao: boolean;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;
  private cacheProdutos: Record<PlanoId, { produtoId: string }> | null = null;

  constructor(opcoes: GatewayAbacatePayOpcoes = {}) {
    const key = opcoes.apiKey ?? process.env.ABACATEPAY_API_KEY ?? '';
    const permitir =
      opcoes.permitirProducao ??
      (process.env.BILLING_PERMITIR_PRODUCAO === 'sim' || process.env.BILLING_PERMITIR_PRODUCAO === 'true');

    if (key.startsWith('abc_prod_') && !permitir) {
      throw new ErroGateway(
        'Chaves de producao da AbacatePay nao sao permitidas neste ambiente.',
        'CHAVE_PRODUCAO_NAO_PERMITIDA'
      );
    }

    this.apiKey = key;
    this.permitirProducao = permitir;
    this.baseUrl = (opcoes.baseUrl ?? process.env.ABACATEPAY_BASE_URL ?? 'https://api.abacatepay.com/v2').replace(
      /\/+$/,
      ''
    );
    this.timeoutMs = opcoes.timeoutMs ?? 20000;
    this.fetchFn = opcoes.fetchFn ?? globalThis.fetch;
  }

  private sanitizar(texto: string): string {
    if (!this.apiKey || !texto) return texto;
    return texto.split(this.apiKey).join('[CHAVE_REDUZIDA]');
  }

  private async requisitar<T>(
    caminho: string,
    metodo: 'GET' | 'POST',
    corpo?: unknown,
    podeRetentar = false
  ): Promise<T> {
    if (!this.apiKey) {
      throw new ErroGateway('Chave de API da AbacatePay nao informada.', 'CHAVE_API_AUSENTE');
    }

    const url = `${this.baseUrl}${caminho}`;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      Accept: 'application/json',
    };

    if (corpo !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    const executarRequisicao = async (): Promise<Response> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        return await this.fetchFn(url, {
          method: metodo,
          headers,
          body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
    };

    let resposta: Response;
    try {
      resposta = await executarRequisicao();
      if (podeRetentar && resposta.status >= 500) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        resposta = await executarRequisicao();
      }
    } catch (erro: any) {
      if (podeRetentar) {
        try {
          await new Promise((resolve) => setTimeout(resolve, 300));
          resposta = await executarRequisicao();
        } catch (segundoErro: any) {
          const msg = this.sanitizar(segundoErro?.message || 'Falha de rede ao conectar com a AbacatePay.');
          throw new ErroGateway(msg, 'FALHA_CONEXAO');
        }
      } else {
        const msg = this.sanitizar(erro?.message || 'Falha de rede ao conectar com a AbacatePay.');
        throw new ErroGateway(msg, 'FALHA_CONEXAO');
      }
    }

    if (!resposta.ok) {
      const status = resposta.status;
      let mensagem = `Erro HTTP ${status} retornado pela AbacatePay.`;
      let codigo = `HTTP_${status}`;
      let detalhe: unknown = undefined;

      try {
        const json = await resposta.json();
        detalhe = json;
        if (json && typeof json.error === 'string') {
          mensagem = this.sanitizar(json.error);
        } else if (json && typeof json.message === 'string') {
          mensagem = this.sanitizar(json.message);
        }
      } catch {
        // corpo nao-JSON mantem mensagem padrao
      }

      throw new ErroGateway(this.sanitizar(mensagem), codigo, status, detalhe);
    }

    try {
      return (await resposta.json()) as T;
    } catch {
      return {} as T;
    }
  }

  async garantirCliente(dados: GarantirClienteParams): Promise<GarantirClienteResultado> {
    const payload: Record<string, unknown> = {
      name: dados.nome,
      email: dados.email,
    };
    if (dados.cpfCnpj) payload.taxId = dados.cpfCnpj;
    if (dados.celular) payload.cellphone = dados.celular;
    if (dados.externoId) payload.metadata = { externoId: dados.externoId };

    const resposta = await this.requisitar<{ data?: { id?: string } }>('/customers/create', 'POST', payload);
    const id = resposta?.data?.id;
    if (!id) {
      throw new ErroGateway('Resposta invalida ao criar cliente na AbacatePay.', 'RESPOSTA_INVALIDA');
    }
    return { clienteId: id };
  }

  async garantirProdutosDosPlanos(): Promise<Record<PlanoId, { produtoId: string }>> {
    if (this.cacheProdutos) {
      return this.cacheProdutos;
    }

    const resultadoParcial: Partial<Record<PlanoId, { produtoId: string }>> = {};

    let produtosExistentes: Array<{ id: string; externalId: string }> = [];
    try {
      const respostaLista = await this.requisitar<{
        data?: Array<{ id: string; externalId: string }>;
      }>('/products/list?limit=100', 'GET', undefined, true);
      if (Array.isArray(respostaLista?.data)) {
        produtosExistentes = respostaLista.data;
      }
    } catch {
      // se falhar listar produtos, tentara criar cada um
    }

    const planos = Object.keys(PLANOS_CONFIG) as PlanoId[];
    for (const planoId of planos) {
      const config = PLANOS_CONFIG[planoId];
      const externalIdEsperado = `plano_${planoId}_mensal`;

      const existente = produtosExistentes.find((p) => p.externalId === externalIdEsperado);
      if (existente?.id) {
        resultadoParcial[planoId] = { produtoId: existente.id };
        continue;
      }

      const respostaCriacao = await this.requisitar<{ data?: { id?: string } }>(
        '/products/create',
        'POST',
        {
          externalId: externalIdEsperado,
          name: `Plano ${config.nome}`,
          price: config.precoCentavos,
          currency: 'BRL',
          cycle: 'MONTHLY',
          description: `Assinatura mensal do plano ${config.nome}`,
        }
      );

      const idCriado = respostaCriacao?.data?.id;
      if (!idCriado) {
        throw new ErroGateway(
          `Falha ao criar produto do plano ${planoId} na AbacatePay.`,
          'FALHA_CRIACAO_PRODUTO'
        );
      }
      resultadoParcial[planoId] = { produtoId: idCriado };
    }

    const resultadoFinal = resultadoParcial as Record<PlanoId, { produtoId: string }>;
    this.cacheProdutos = resultadoFinal;
    return resultadoFinal;
  }

  async criarAssinaturaCartao(params: CriarAssinaturaCartaoParams): Promise<AssinaturaCartaoResultado> {
    const produtos = await this.garantirProdutosDosPlanos();
    const produto = produtos[params.planoId];
    if (!produto?.produtoId) {
      throw new ErroGateway(`Produto nao encontrado para o plano ${params.planoId}.`, 'PLANO_NAO_ENCONTRADO');
    }

    const payload = {
      items: [{ id: produto.produtoId, quantity: 1 }],
      customerId: params.clienteId,
      methods: ['CARD'],
      returnUrl: params.retornoUrl,
      completionUrl: params.concluidoUrl,
      externalId: params.externoId,
      retryPolicy: {
        maxRetry: 3,
        retryEvery: 1,
      },
    };

    const resposta = await this.requisitar<{ data?: { id?: string; url?: string } }>(
      '/subscriptions/create',
      'POST',
      payload
    );

    const assinaturaId = resposta?.data?.id;
    const checkoutUrl = resposta?.data?.url;
    if (!assinaturaId || !checkoutUrl) {
      throw new ErroGateway(
        'Resposta invalida ao criar assinatura com cartao na AbacatePay.',
        'RESPOSTA_INVALIDA'
      );
    }

    return { assinaturaId, checkoutUrl };
  }

  async cancelarAssinatura(assinaturaId: string): Promise<void> {
    await this.requisitar('/subscriptions/cancel', 'POST', { id: assinaturaId });
  }

  async trocarPlanoAssinatura(assinaturaId: string, novoPlanoId: PlanoId): Promise<void> {
    const produtos = await this.garantirProdutosDosPlanos();
    const novoProduto = produtos[novoPlanoId];
    if (!novoProduto?.produtoId) {
      throw new ErroGateway(`Produto nao encontrado para o plano ${novoPlanoId}.`, 'PLANO_NAO_ENCONTRADO');
    }

    await this.requisitar('/subscriptions/change-plan', 'POST', {
      id: assinaturaId,
      productId: novoProduto.produtoId,
      quantity: 1,
    });
  }

  async criarCobrancaPix(params: CriarCobrancaPixParams): Promise<CobrancaPixResultado> {
    const payload = {
      method: 'PIX',
      data: {
        amount: params.valorCentavos,
        expiresIn: params.expiraEmSegundos,
        description: params.descricao,
        externalId: params.externoId,
        customerId: params.clienteId,
      },
    };

    const resposta = await this.requisitar<{
      data?: {
        id?: string;
        brCode?: string;
        brCodeBase64?: string;
        expiresAt?: string;
      };
    }>('/transparents/create', 'POST', payload);

    const data = resposta?.data;
    if (!data?.id || !data?.brCode || !data?.brCodeBase64 || !data?.expiresAt) {
      throw new ErroGateway('Resposta incompleta ao criar cobranca PIX na AbacatePay.', 'RESPOSTA_INVALIDA');
    }

    return {
      cobrancaId: data.id,
      brCode: data.brCode,
      brCodeImagemBase64: data.brCodeBase64,
      expiraEm: new Date(data.expiresAt),
    };
  }

  async simularPagamentoPix(cobrancaId: string): Promise<void> {
    await this.requisitar(
      `/transparents/simulate-payment?id=${encodeURIComponent(cobrancaId)}`,
      'POST',
      undefined
    );
  }

  async consultarCobranca(cobrancaId: string): Promise<ConsultarCobrancaResultado> {
    const rota = cobrancaId.startsWith('bill_')
      ? `/checkouts/get?id=${encodeURIComponent(cobrancaId)}`
      : `/transparents/check?id=${encodeURIComponent(cobrancaId)}`;

    const resposta = await this.requisitar<{ data?: { status?: string } }>(
      rota,
      'GET',
      undefined,
      true
    );

    const status = resposta?.data?.status;
    if (!status) {
      throw new ErroGateway('Status da cobranca nao retornado pela AbacatePay.', 'RESPOSTA_INVALIDA');
    }

    return { status };
  }
}
