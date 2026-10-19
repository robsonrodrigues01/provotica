import type { PlanoId } from '../tipos';
export type { PlanoId };

export interface GarantirClienteParams {
  nome: string;
  email: string;
  cpfCnpj?: string;
  celular?: string;
  externoId?: string;
}

export interface GarantirClienteResultado {
  clienteId: string;
}

export interface CriarAssinaturaCartaoParams {
  clienteId: string;
  planoId: PlanoId;
  retornoUrl: string;
  concluidoUrl: string;
  externoId?: string;
}

export interface AssinaturaCartaoResultado {
  assinaturaId: string;
  checkoutUrl: string;
}

export interface CriarCobrancaPixParams {
  clienteId?: string;
  valorCentavos: number;
  expiraEmSegundos: number;
  descricao: string;
  externoId?: string;
}

export interface CobrancaPixResultado {
  cobrancaId: string;
  brCode: string;
  brCodeImagemBase64: string;
  expiraEm: Date;
}

export interface ConsultarCobrancaResultado {
  status: string;
}

export interface GatewayPagamento {
  garantirCliente(dados: GarantirClienteParams): Promise<GarantirClienteResultado>;
  garantirProdutosDosPlanos(): Promise<Record<PlanoId, { produtoId: string }>>;
  criarAssinaturaCartao(params: CriarAssinaturaCartaoParams): Promise<AssinaturaCartaoResultado>;
  cancelarAssinatura(assinaturaId: string): Promise<void>;
  trocarPlanoAssinatura(assinaturaId: string, novoPlanoId: PlanoId): Promise<void>;
  criarCobrancaPix(params: CriarCobrancaPixParams): Promise<CobrancaPixResultado>;
  simularPagamentoPix(cobrancaId: string): Promise<void>;
  consultarCobranca(cobrancaId: string): Promise<ConsultarCobrancaResultado>;
}

export class ErroGateway extends Error {
  readonly codigo: string;
  readonly httpStatus?: number;
  readonly detalhe?: unknown;

  constructor(mensagem: string, codigo: string, httpStatus?: number, detalhe?: unknown) {
    super(mensagem);
    this.name = 'ErroGateway';
    this.codigo = codigo;
    this.httpStatus = httpStatus;
    this.detalhe = detalhe;
    Object.setPrototypeOf(this, ErroGateway.prototype);
  }
}

export type TipoEventoGateway =
  | 'assinatura_ativada'
  | 'assinatura_renovada'
  | 'assinatura_falhou'
  | 'assinatura_cancelada'
  | 'assinatura_plano_alterado'
  | 'pix_pago'
  | 'pix_reembolsado'
  | 'pagamento_reembolsado'
  | 'ignorado';

export interface EventoGateway {
  idEvento: string;
  tipo: TipoEventoGateway;
  assinaturaId?: string;
  cobrancaId?: string;
  externoId?: string;
  valorCentavos?: number;
  canceladaPor?: string;
  motivo?: string;
  bruto: unknown;
}

export interface VerificarWebhookParams {
  corpoCru: string;
  headers: Record<string, string | string[] | undefined>;
  query: Record<string, string | string[] | undefined> | URLSearchParams;
  segredo?: string;
  chavePublica?: string;
}

export interface VerificarWebhookResultado {
  ok: boolean;
  motivo?: string;
}
