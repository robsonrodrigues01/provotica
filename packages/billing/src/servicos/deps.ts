// packages/billing/src/servicos/deps.ts
// Injeção de dependências para a camada de serviços de cobrança

import fs from "node:fs";
import { type CalendarioOpcoes, opcoesDoAmbiente } from "@provotica/shared";
import type {
  Assinatura,
  Cobranca,
  MovimentoCredito,
  OrigemCredito,
  PedidoReembolso,
  TipoMovimentoCredito,
  SaldoCreditos,
} from "../tipos";
import type {
  GatewayPagamento,
} from "../gateway/tipos";
import { GatewaySimulado } from "../gateway/simulado";
import { GatewayAbacatePay } from "../gateway/abacatepay";
import { criarNotificadorPadrao, type NotificadorBilling } from "./avisos";

export interface DebitoResultado {
  ok: boolean;
  usadosBoasVindas: number;
  usadosPack: number;
}

export interface CreditarLojaParams {
  lojaId: string;
  origem: OrigemCredito;
  quantidade: number;
  tipo: TipoMovimentoCredito;
  referencia?: string | null;
  chave?: string | null;
  expiraEm?: Date | null;
}

export interface DebitarCreditosParams {
  lojaId: string;
  quantidade: number;
  referencia: string;
  chave: string;
}

export interface DevolverCreditosParams {
  lojaId: string;
  chaveDebito: string;
  chaveDevolucao: string;
}

export interface SalvarAssinaturaDados {
  lojaId: string;
  planoId: string;
  formaPagamento: "cartao" | "pix" | "cortesia";
  status:
    | "aguardando_pagamento"
    | "ativa"
    | "em_atraso"
    | "cancelamento_agendado"
    | "cancelada";
  gatewayAssinaturaId?: string | null;
  gatewayClienteId?: string | null;
  periodoInicio?: Date | null;
  periodoFim?: Date | null;
  proximaCobrancaEm?: Date | null;
  cancelarNoFimDoCiclo?: boolean;
  canceladaEm?: Date | null;
  planoPendenteId?: string | null;
  atrasoDesde?: Date | null;
  foraDoArEm?: Date | null;
  primeiraCobrancaPagaEm?: Date | null;
  creditosPlanoEntregues?: boolean;
}

export interface RegistrarCobrancaDados {
  id?: string;
  lojaId: string;
  tipo: "assinatura" | "mensalidade_pix" | "pack";
  gatewayId?: string | null;
  valorCentavos: number;
  status: "pendente" | "paga" | "expirada" | "falhou" | "reembolsada";
  vencimentoEm?: Date | null;
  expiraEm?: Date | null;
  pagaEm?: Date | null;
  packQtd?: number | null;
  planoId?: string | null;
  brCode?: string | null;
  brCodeImagem?: string | null;
  externoId?: string | null;
}

export interface CriarPedidoReembolsoDados {
  lojaId: string;
  cobrancaId: string;
  motivo: string;
}

export interface GravarEmailSaidaDados {
  lojaId?: string | null;
  para: string;
  assunto: string;
  corpo: string;
  driver?: string | null;
}

export interface RepositorioBilling {
  saldoDaLoja(lojaId: string): Promise<SaldoCreditos>;
  extratoDaLoja(
    lojaId: string,
    opcoes?: { limite?: number; antesDeId?: number | string }
  ): Promise<MovimentoCredito[]>;
  assinaturaDaLoja(lojaId: string): Promise<Assinatura | null>;
  cobrancasDaLoja(lojaId: string): Promise<Cobranca[]>;
  pedidosReembolsoDaLoja(lojaId: string): Promise<PedidoReembolso[]>;
  creditarLoja(dados: CreditarLojaParams): Promise<boolean>;
  debitarCreditos(dados: DebitarCreditosParams): Promise<DebitoResultado>;
  devolverCreditos(dados: DevolverCreditosParams): Promise<boolean>;
  expirarCreditosVencidos(agora?: Date): Promise<number>;
  salvarAssinatura(dados: SalvarAssinaturaDados): Promise<Assinatura>;
  atualizarAssinatura(
    lojaId: string,
    parcial: Partial<Assinatura>
  ): Promise<Assinatura | null>;
  registrarCobranca(dados: RegistrarCobrancaDados): Promise<Cobranca>;
  atualizarCobranca(
    gatewayIdOuId: string,
    parcial: Partial<Cobranca>
  ): Promise<Cobranca | null>;
  buscarCobrancaPorGatewayId(gatewayId: string): Promise<Cobranca | null>;
  buscarCobrancaPorExternoId(externoId: string): Promise<Cobranca | null>;
  buscarCobrancaPorId(id: string): Promise<Cobranca | null>;
  registrarEventoWebhook(id: string, tipo: string): Promise<boolean>;
  marcarEventoProcessado(
    id: string,
    resultado: string,
    erro?: string | null
  ): Promise<void>;
  buscarEventoWebhook?(
    id: string
  ): Promise<{ id: string; tipo: string; resultado: string | null; erro: string | null } | null>;
  criarPedidoReembolso(dados: CriarPedidoReembolsoDados): Promise<PedidoReembolso>;
  registrarAviso(
    lojaId: string,
    tipo: string,
    referencia: string
  ): Promise<boolean>;
  gravarEmailSaida(dados: GravarEmailSaidaDados): Promise<string>;
  listarAssinaturasParaRotina(agora?: Date): Promise<Assinatura[]>;
  contarCreditosCompradosConsumidos(lojaId: string): Promise<number>;
  contarProdutos(lojaId: string): Promise<number>;
  obterEmailDonoLoja?(lojaId: string): Promise<string | null>;
}

export interface Dependencias {
  gateway: GatewayPagamento;
  repo: RepositorioBilling;
  notificador: NotificadorBilling;
  agora: () => Date;
  calendario: CalendarioOpcoes;
  appUrl: string;
  webhookSecret?: string;
  chavePublicaWebhook?: string;
}

export function criarRelogioAmbiente(env?: Record<string, string | undefined>): () => Date {
  return () => {
    const ambiente = env ?? (typeof process !== "undefined" ? process.env : {});
    const relogioTeste =
      ambiente.BILLING_RELOGIO_TESTE ??
      process.env.BILLING_RELOGIO_TESTE ??
      (fs.existsSync("/tmp/provotica-relogio-teste.txt") ? "/tmp/provotica-relogio-teste.txt" : undefined);
    const nodeEnv = ambiente.NODE_ENV ?? process.env.NODE_ENV;
    if (nodeEnv !== "production" && relogioTeste) {
      const valor = relogioTeste.trim();
      if (valor.startsWith("/") || valor.includes(".txt")) {
        try {
          if (fs.existsSync(valor)) {
            const conteudo = fs.readFileSync(valor, "utf8").trim();
            if (conteudo) {
              const d = new Date(conteudo);
              if (!Number.isNaN(d.getTime())) {
                return d;
              }
            }
          }
        } catch {
          // ignora erro e fallback para new Date
        }
      } else {
        const d = new Date(valor);
        if (!Number.isNaN(d.getTime())) {
          return d;
        }
      }
    }
    return new Date();
  };
}

export function criarDependenciasPadrao(
  env?: Record<string, string | undefined>,
  repoInjetado?: RepositorioBilling
): Dependencias {
  const ambiente = env ?? (typeof process !== "undefined" ? process.env : {});
  const agora = criarRelogioAmbiente(ambiente);
  const calendario = opcoesDoAmbiente(ambiente);
  const webhookSecret = ambiente.ABACATEPAY_WEBHOOK_SECRET;

  const emProducao = ambiente.NODE_ENV === "production";
  const pediuSimulado = ambiente.BILLING_GATEWAY === "simulado";
  if (emProducao && !ambiente.ABACATEPAY_API_KEY) {
    throw new Error(
      "Cobranca mal configurada: em producao (NODE_ENV=production) o gateway simulado e proibido e ABACATEPAY_API_KEY nao esta definida. Defina ABACATEPAY_API_KEY no ambiente."
    );
  }
  if (emProducao && pediuSimulado) {
    throw new Error(
      "Cobranca mal configurada: BILLING_GATEWAY=simulado nao e permitido em producao (NODE_ENV=production). Remova a variavel e use o AbacatePay."
    );
  }

  // Mesmo criterio do gateway (NODE_ENV=production, que a Vercel tambem usa em previas): sem APP_URL_BASE o
  // retorno do checkout apontaria para localhost.
  if (emProducao && !ambiente.APP_URL_BASE?.trim()) {
    throw new Error(
      "Cobranca mal configurada: em producao (NODE_ENV=production) APP_URL_BASE nao esta definida e o retorno do checkout apontaria para localhost. Defina APP_URL_BASE com o endereco publico do painel (ex.: https://app.provotica.com.br)."
    );
  }
  const appUrl = ambiente.APP_URL_BASE?.trim() || "http://app.localhost:3000";

  const usarSimulado = pediuSimulado || !ambiente.ABACATEPAY_API_KEY;

  const gateway: GatewayPagamento = usarSimulado
    ? new GatewaySimulado({
        relogio: agora,
        segredoWebhook: webhookSecret,
      })
    : new GatewayAbacatePay({
        apiKey: ambiente.ABACATEPAY_API_KEY!,
        baseUrl: ambiente.ABACATEPAY_BASE_URL,
        permitirProducao: ambiente.BILLING_PERMITIR_PRODUCAO === "sim",
      });

  const repo: RepositorioBilling = repoInjetado ?? criarRepoPadrao();
  const notificador = criarNotificadorPadrao(repo, ambiente);

  return {
    gateway,
    repo,
    notificador,
    agora,
    calendario,
    appUrl,
    webhookSecret,
  };
}

function criarRepoPadrao(): RepositorioBilling {
  // Conecta dinamicamente com as funcoes exportadas por @provotica/db
  return {
    async saldoDaLoja(lojaId: string) {
      const db = await import("@provotica/db");
      return db.saldoDaLoja(lojaId);
    },
    async extratoDaLoja(lojaId: string, opcoes) {
      const db = await import("@provotica/db");
      return db.extratoDaLoja(lojaId, opcoes);
    },
    async assinaturaDaLoja(lojaId: string) {
      const db = await import("@provotica/db");
      return (await db.assinaturaDaLoja(lojaId)) as any;
    },
    async cobrancasDaLoja(lojaId: string) {
      const db = await import("@provotica/db");
      return (await db.cobrancasDaLoja(lojaId)) as any;
    },
    async pedidosReembolsoDaLoja(lojaId: string) {
      const db = await import("@provotica/db");
      return (await db.pedidosReembolsoDaLoja(lojaId)) as any;
    },
    async creditarLoja(dados) {
      const db = await import("@provotica/db");
      return db.creditarLoja(dados as any);
    },
    async debitarCreditos(dados) {
      const db = await import("@provotica/db");
      return db.debitarCreditos(dados as any);
    },
    async devolverCreditos(dados) {
      const db = await import("@provotica/db");
      return db.devolverCreditos(dados as any);
    },
    async expirarCreditosVencidos(agora) {
      const db = await import("@provotica/db");
      return db.expirarCreditosVencidos(agora);
    },
    async salvarAssinatura(dados) {
      const db = await import("@provotica/db");
      return (await db.salvarAssinatura(dados as any)) as any;
    },
    async atualizarAssinatura(lojaId, parcial) {
      const db = await import("@provotica/db");
      return (await db.atualizarAssinatura(lojaId, parcial as any)) as any;
    },
    async registrarCobranca(dados) {
      const db = await import("@provotica/db");
      return (await db.registrarCobranca(dados as any)) as any;
    },
    async atualizarCobranca(gatewayIdOuId, parcial) {
      const db = await import("@provotica/db");
      return (await db.atualizarCobranca(gatewayIdOuId, parcial as any)) as any;
    },
    async buscarCobrancaPorGatewayId(gatewayId) {
      const db = await import("@provotica/db");
      return (await db.buscarCobrancaPorGatewayId(gatewayId)) as any;
    },
    async buscarCobrancaPorExternoId(externoId) {
      const db = await import("@provotica/db");
      return (await db.buscarCobrancaPorExternoId(externoId)) as any;
    },
    async buscarCobrancaPorId(id) {
      const db = await import("@provotica/db");
      return (await db.buscarCobrancaPorId(id)) as any;
    },
    async registrarEventoWebhook(id, tipo) {
      const db = await import("@provotica/db");
      return db.registrarEventoWebhook(id, tipo);
    },
    async marcarEventoProcessado(id, resultado, erro) {
      const db = await import("@provotica/db");
      return db.marcarEventoProcessado(id, resultado, erro);
    },
    async criarPedidoReembolso(dados) {
      const db = await import("@provotica/db");
      return (await db.criarPedidoReembolso(dados)) as any;
    },
    async registrarAviso(lojaId, tipo, referencia) {
      const db = await import("@provotica/db");
      return db.registrarAviso(lojaId, tipo, referencia);
    },
    async gravarEmailSaida(dados) {
      const db = await import("@provotica/db");
      return db.gravarEmailSaida(dados);
    },
    async listarAssinaturasParaRotina(agora) {
      const db = await import("@provotica/db");
      return (await db.listarAssinaturasParaRotina(agora)) as any;
    },
    async contarCreditosCompradosConsumidos(lojaId) {
      const db = await import("@provotica/db");
      return db.contarCreditosCompradosConsumidos(lojaId);
    },
    async contarProdutos(lojaId) {
      const db = await import("@provotica/db");
      return db.contarProdutos(lojaId);
    },
    async obterEmailDonoLoja(lojaId) {
      const db = (await import("@provotica/db")) as any;
      if (typeof db.obterEmailDonoLoja === "function") {
        return db.obterEmailDonoLoja(lojaId);
      }
      return null;
    },
  };
}
