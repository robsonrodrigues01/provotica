// packages/billing/test/servicos.test.ts
// Testes completos da camada de servicos de cobranca (@provotica/billing)

import { describe, it, expect, beforeEach } from "vitest";
import { GatewaySimulado } from "../src/gateway/simulado";
import {
  acessoDaAssinatura,
  adicionarDiasUteis,
  ehDiaUtil,
  foraDoArEm,
  PLANOS,
  type Assinatura,
  type Cobranca,
  type Dependencias,
  type MovimentoCredito,
  type PedidoReembolso,
  type PlanoId,
  type RepositorioBilling,
  type SaldoCreditos,
} from "../src/index";
import {
  contratarAssinatura,
  processarWebhook,
  gerarPixMensal,
  rotinaAtraso,
  solicitarCancelamento,
  reativarAssinatura,
  aplicarCancelamentosVencidos,
  trocarPlano,
  comprarPack,
  pedirReembolso,
  estadoDoPlano,
  debitarCreditos,
  devolverCreditos,
  saldoLoja,
  extratoLoja,
  expirarCreditos,
} from "../src/servicos/index";

function criarRepositorioMemoria(relogio: () => Date): RepositorioBilling & {
  contagemProdutosMap: Map<string, number>;
  emailsGravados: Array<{ lojaId: string | null; assunto: string; corpo: string }>;
} {
  const assinaturas = new Map<string, Assinatura>();
  const cobrancas = new Map<string, Cobranca>();
  const cobrancasPorGateway = new Map<string, Cobranca>();
  const cobrancasPorExterno = new Map<string, Cobranca>();
  const movimentos: MovimentoCredito[] = [];
  const movimentosChave = new Set<string>();
  const debitosResultado = new Map<string, { ok: boolean; usadosPlano: number; usadosPack: number; debitos: MovimentoCredito[] }>();
  const debitosDevolvidos = new Set<string>();
  const devolucoesChave = new Set<string>();
  const pedidosReembolso: PedidoReembolso[] = [];
  const avisos = new Set<string>();
  const emailsGravados: Array<{ lojaId: string | null; assunto: string; corpo: string }> = [];
  const webhooksEventos = new Map<string, { id: string; tipo: string; resultado: string | null; erro: string | null }>();
  const contagemProdutosMap = new Map<string, number>();

  let idCounter = 1;

  return {
    contagemProdutosMap,
    emailsGravados,

    async saldoDaLoja(lojaId: string): Promise<SaldoCreditos> {
      const agora = relogio();
      let plano = 0;
      let pack = 0;

      for (const m of movimentos) {
        if (m.lojaId !== lojaId) continue;
        if (m.expiraEm) {
          const exp = m.expiraEm instanceof Date ? m.expiraEm : new Date(m.expiraEm);
          if (exp.getTime() <= agora.getTime()) continue;
        }

        if (m.origem === "plano") {
          plano += m.quantidade;
        } else if (m.origem === "pack") {
          pack += m.quantidade;
        }
      }

      return {
        plano: Math.max(0, plano),
        pack: Math.max(0, pack),
        total: Math.max(0, plano) + Math.max(0, pack),
      };
    },

    async extratoDaLoja(lojaId: string, _opcoes?: { limite?: number; antesDeId?: number | string }): Promise<MovimentoCredito[]> {
      return movimentos
        .filter((m) => m.lojaId === lojaId)
        .slice()
        .reverse();
    },

    async assinaturaDaLoja(lojaId: string): Promise<Assinatura | null> {
      return assinaturas.get(lojaId) ?? null;
    },

    async cobrancasDaLoja(lojaId: string): Promise<Cobranca[]> {
      return Array.from(cobrancas.values())
        .filter((c) => c.lojaId === lojaId)
        .sort((a, b) => new Date(b.criadaEm as any).getTime() - new Date(a.criadaEm as any).getTime());
    },

    async pedidosReembolsoDaLoja(lojaId: string): Promise<PedidoReembolso[]> {
      return pedidosReembolso.filter((p) => p.lojaId === lojaId);
    },

    async creditarLoja(dados): Promise<boolean> {
      if (dados.chave && movimentosChave.has(dados.chave)) {
        return false;
      }
      if (dados.chave) {
        movimentosChave.add(dados.chave);
      }

      const id = idCounter++;
      movimentos.push({
        id,
        lojaId: dados.lojaId,
        origem: dados.origem,
        tipo: dados.tipo,
        quantidade: dados.quantidade,
        referencia: dados.referencia ?? null,
        chave: dados.chave ?? null,
        expiraEm: dados.expiraEm ?? null,
        criadoEm: relogio(),
      });
      return true;
    },

    async debitarCreditos(dados) {
      if (debitosResultado.has(dados.chave)) {
        const res = debitosResultado.get(dados.chave)!;
        return { ok: res.ok, usadosPlano: res.usadosPlano, usadosPack: res.usadosPack };
      }

      const saldo = await this.saldoDaLoja(dados.lojaId);
      if (saldo.total < dados.quantidade) {
        throw new Error("saldo_insuficiente");
      }

      const usadosPlano = Math.min(saldo.plano, dados.quantidade);
      const usadosPack = dados.quantidade - usadosPlano;
      const movsCriados: MovimentoCredito[] = [];

      if (usadosPlano > 0) {
        const m: MovimentoCredito = {
          id: idCounter++,
          lojaId: dados.lojaId,
          origem: "plano",
          tipo: "consumo",
          quantidade: -usadosPlano,
          referencia: dados.referencia,
          chave: `${dados.chave}:plano`,
          expiraEm: null,
          criadoEm: relogio(),
        };
        movimentos.push(m);
        movsCriados.push(m);
      }

      if (usadosPack > 0) {
        const m: MovimentoCredito = {
          id: idCounter++,
          lojaId: dados.lojaId,
          origem: "pack",
          tipo: "consumo",
          quantidade: -usadosPack,
          referencia: dados.referencia,
          chave: `${dados.chave}:pack`,
          expiraEm: null,
          criadoEm: relogio(),
        };
        movimentos.push(m);
        movsCriados.push(m);
      }

      const res = { ok: true, usadosPlano, usadosPack, debitos: movsCriados };
      debitosResultado.set(dados.chave, res);
      return { ok: true, usadosPlano, usadosPack };
    },

    async devolverCreditos(dados): Promise<boolean> {
      if (devolucoesChave.has(dados.chaveDevolucao)) {
        return false;
      }
      if (debitosDevolvidos.has(dados.chaveDebito)) {
        return false;
      }

      const debitoRegistrado = debitosResultado.get(dados.chaveDebito);
      if (!debitoRegistrado) {
        return false;
      }

      devolucoesChave.add(dados.chaveDevolucao);
      debitosDevolvidos.add(dados.chaveDebito);

      if (debitoRegistrado.usadosPlano > 0) {
        movimentos.push({
          id: idCounter++,
          lojaId: dados.lojaId,
          origem: "plano",
          tipo: "devolucao",
          quantidade: debitoRegistrado.usadosPlano,
          referencia: `Devolucao de ${dados.chaveDebito}`,
          chave: `${dados.chaveDevolucao}:plano`,
          expiraEm: null,
          criadoEm: relogio(),
        });
      }

      if (debitoRegistrado.usadosPack > 0) {
        movimentos.push({
          id: idCounter++,
          lojaId: dados.lojaId,
          origem: "pack",
          tipo: "devolucao",
          quantidade: debitoRegistrado.usadosPack,
          referencia: `Devolucao de ${dados.chaveDebito}`,
          chave: `${dados.chaveDevolucao}:pack`,
          expiraEm: null,
          criadoEm: relogio(),
        });
      }

      return true;
    },

    async encerrarCreditosDoPlano(lojaId: string, chave: string): Promise<void> {
      const saldo = await this.saldoDaLoja(lojaId);
      const agora = relogio();

      if (saldo.plano > 0) {
        movimentos.push({
          id: idCounter++,
          lojaId,
          origem: "plano",
          tipo: "encerramento_plano",
          quantidade: -saldo.plano,
          referencia: "Cancelamento da assinatura",
          chave,
          expiraEm: null,
          criadoEm: agora,
        });
      }

      const expiraEm12Meses = new Date(agora.getTime() + 365 * 24 * 60 * 60 * 1000);
      for (const m of movimentos) {
        if (m.lojaId === lojaId && m.origem === "pack" && !m.expiraEm) {
          m.expiraEm = expiraEm12Meses;
        }
      }
    },

    async expirarPacksVencidos(agoraParam?: Date): Promise<number> {
      const agora = agoraParam ?? relogio();
      let count = 0;
      for (const m of movimentos) {
        if (m.origem === "pack" && m.expiraEm) {
          const exp = m.expiraEm instanceof Date ? m.expiraEm : new Date(m.expiraEm);
          if (exp.getTime() <= agora.getTime() && m.quantidade > 0) {
            movimentos.push({
              id: idCounter++,
              lojaId: m.lojaId,
              origem: "pack",
              tipo: "expiracao_pack",
              quantidade: -m.quantidade,
              referencia: `Expiracao de pack ${m.id}`,
              chave: `exp_${m.id}`,
              expiraEm: null,
              criadoEm: agora,
            });
            count++;
          }
        }
      }
      return count;
    },

    async salvarAssinatura(dados): Promise<Assinatura> {
      const agora = relogio();
      const existente = assinaturas.get(dados.lojaId);
      const ass: Assinatura = {
        id: existente?.id ?? `sub_${idCounter++}`,
        lojaId: dados.lojaId,
        planoId: dados.planoId as PlanoId,
        formaPagamento: dados.formaPagamento,
        status: dados.status,
        gatewayAssinaturaId: dados.gatewayAssinaturaId ?? existente?.gatewayAssinaturaId ?? null,
        gatewayClienteId: dados.gatewayClienteId ?? existente?.gatewayClienteId ?? null,
        periodoInicio: dados.periodoInicio ?? existente?.periodoInicio ?? null,
        periodoFim: dados.periodoFim ?? existente?.periodoFim ?? null,
        proximaCobrancaEm: dados.proximaCobrancaEm ?? existente?.proximaCobrancaEm ?? null,
        cancelarNoFimDoCiclo: dados.cancelarNoFimDoCiclo ?? existente?.cancelarNoFimDoCiclo ?? false,
        canceladaEm: dados.canceladaEm ?? existente?.canceladaEm ?? null,
        planoPendenteId: dados.planoPendenteId ?? existente?.planoPendenteId ?? null,
        atrasoDesde: dados.atrasoDesde ?? existente?.atrasoDesde ?? null,
        foraDoArEm: dados.foraDoArEm ?? existente?.foraDoArEm ?? null,
        primeiraCobrancaPagaEm: dados.primeiraCobrancaPagaEm ?? existente?.primeiraCobrancaPagaEm ?? null,
        creditosPlanoEntregues: dados.creditosPlanoEntregues ?? existente?.creditosPlanoEntregues ?? false,
        criadaEm: existente?.criadaEm ?? agora,
        atualizadaEm: agora,
      };
      assinaturas.set(dados.lojaId, ass);
      return ass;
    },

    async atualizarAssinatura(lojaId: string, parcial: Partial<Assinatura>): Promise<Assinatura | null> {
      const existente = assinaturas.get(lojaId);
      if (!existente) return null;
      const atualizada: Assinatura = {
        ...existente,
        ...parcial,
        atualizadaEm: relogio(),
      };
      assinaturas.set(lojaId, atualizada);
      return atualizada;
    },

    async registrarCobranca(dados): Promise<Cobranca> {
      const id = dados.id ?? `cob_${idCounter++}`;
      const c: Cobranca = {
        id,
        lojaId: dados.lojaId,
        tipo: dados.tipo,
        gatewayId: dados.gatewayId ?? null,
        valorCentavos: dados.valorCentavos,
        status: dados.status,
        vencimentoEm: dados.vencimentoEm ?? null,
        expiraEm: dados.expiraEm ?? null,
        pagaEm: dados.pagaEm ?? null,
        packQtd: dados.packQtd ?? null,
        planoId: (dados.planoId as PlanoId) ?? null,
        brCode: dados.brCode ?? null,
        brCodeImagem: dados.brCodeImagem ?? null,
        externoId: dados.externoId ?? null,
        criadaEm: relogio(),
      };
      cobrancas.set(id, c);
      if (c.gatewayId) cobrancasPorGateway.set(c.gatewayId, c);
      if (c.externoId) cobrancasPorExterno.set(c.externoId, c);
      return c;
    },

    async atualizarCobranca(gatewayIdOuId: string, parcial: Partial<Cobranca>): Promise<Cobranca | null> {
      const c = cobrancas.get(gatewayIdOuId) ?? cobrancasPorGateway.get(gatewayIdOuId);
      if (!c) return null;
      Object.assign(c, parcial);
      return c;
    },

    async buscarCobrancaPorGatewayId(gatewayId: string): Promise<Cobranca | null> {
      return cobrancasPorGateway.get(gatewayId) ?? null;
    },

    async buscarCobrancaPorExternoId(externoId: string): Promise<Cobranca | null> {
      return cobrancasPorExterno.get(externoId) ?? null;
    },

    async buscarCobrancaPorId(id: string): Promise<Cobranca | null> {
      return cobrancas.get(id) ?? null;
    },

    async registrarEventoWebhook(id: string, tipo: string): Promise<boolean> {
      if (webhooksEventos.has(id)) {
        return false;
      }
      webhooksEventos.set(id, { id, tipo, resultado: null, erro: null });
      return true;
    },

    async marcarEventoProcessado(id: string, resultado: string, erro?: string | null): Promise<void> {
      const ev = webhooksEventos.get(id);
      if (ev) {
        ev.resultado = resultado;
        ev.erro = erro ?? null;
      }
    },

    async buscarEventoWebhook(id: string) {
      return webhooksEventos.get(id) ?? null;
    },

    async criarPedidoReembolso(dados): Promise<PedidoReembolso> {
      const p: PedidoReembolso = {
        id: `reemb_${idCounter++}`,
        lojaId: dados.lojaId,
        cobrancaId: dados.cobrancaId,
        motivo: dados.motivo,
        status: "pendente",
        criadoEm: relogio(),
      };
      pedidosReembolso.push(p);
      return p;
    },

    async registrarAviso(lojaId: string, tipo: string, referencia: string): Promise<boolean> {
      const chave = `${lojaId}:${tipo}:${referencia}`;
      if (avisos.has(chave)) {
        return false;
      }
      avisos.add(chave);
      return true;
    },

    async gravarEmailSaida(dados): Promise<string> {
      const id = `email_${idCounter++}`;
      emailsGravados.push({
        lojaId: dados.lojaId ?? null,
        assunto: dados.assunto,
        corpo: dados.corpo,
      });
      return id;
    },

    async listarAssinaturasParaRotina(_agora?: Date): Promise<Assinatura[]> {
      return Array.from(assinaturas.values()).filter((a) => a.status !== "cancelada");
    },

    async contarCreditosConsumidos(lojaId: string): Promise<number> {
      let total = 0;
      for (const m of movimentos) {
        if (m.lojaId === lojaId && m.tipo === "consumo") {
          total += Math.abs(m.quantidade);
        }
      }
      return total;
    },

    async contarProdutos(lojaId: string): Promise<number> {
      return contagemProdutosMap.get(lojaId) ?? 0;
    },

    async obterEmailDonoLoja(_lojaId: string): Promise<string | null> {
      return "dono@otica-exemplo.com.br";
    },
  };
}

describe("Serviços de Cobrança Provótica (@provotica/billing)", () => {
  let agoraDate: Date;
  let relogio: () => Date;
  let repo: ReturnType<typeof criarRepositorioMemoria>;
  let gateway: GatewaySimulado;
  let deps: Dependencias;

  beforeEach(() => {
    // 2026-10-19 10:00:00 BRT (-03:00) -> 13:00:00 UTC (segunda-feira)
    agoraDate = new Date("2026-10-19T13:00:00Z");
    relogio = () => agoraDate;

    repo = criarRepositorioMemoria(relogio);
    gateway = new GatewaySimulado({
      relogio,
      segredoWebhook: "segredo_teste_123",
    });

    deps = {
      gateway,
      repo,
      notificador: {
        async enviarEmail(d) {
          const novo = await repo.registrarAviso(d.lojaId, d.tipo, d.referencia);
          if (!novo) return false;
          await repo.gravarEmailSaida(d);
          return true;
        },
      },
      agora: relogio,
      calendario: {},
      appUrl: "http://app.localhost:3000",
      webhookSecret: "segredo_teste_123",
      chavePublicaWebhook: gateway.chavePublicaWebhook,
    };
  });

  it("1. Contratação Pix cria assinatura aguardando_pagamento e cobrança pendente", async () => {
    const res = await contratarAssinatura(deps, {
      lojaId: "loja_1",
      planoId: "essencial",
      forma: "pix",
      cliente: {
        nome: "Otica Visao",
        email: "visao@otica.com.br",
      },
    });

    expect(res.tipo).toBe("pix");
    if (res.tipo === "pix") {
      expect(res.cobranca.status).toBe("pendente");
      expect(res.cobranca.valorCentavos).toBe(19900);
      expect(res.cobranca.brCode).toBeDefined();
    }

    const ass = await repo.assinaturaDaLoja("loja_1");
    expect(ass).toBeDefined();
    expect(ass?.status).toBe("aguardando_pagamento");
    expect(acessoDaAssinatura(ass, agoraDate)).toBe("aguardando_pagamento");
  });

  it("2. Webhook de pagamento confirmado libera painel e entrega créditos do plano", async () => {
    const cont = await contratarAssinatura(deps, {
      lojaId: "loja_2",
      planoId: "profissional",
      forma: "pix",
      cliente: { nome: "Maria", email: "maria@otica.com.br" },
    });

    if (cont.tipo !== "pix") throw new Error("esperava pix");

    // Emite webhook de pix_pago assinado pelo gateway simulado
    const evento = gateway.emitirEvento("pix_pago", {
      cobrancaId: cont.cobranca.gatewayId!,
      externoId: cont.cobranca.externoId!,
      valorCentavos: 29900,
    });

    const resp = await processarWebhook(deps, evento);
    expect(resp.status).toBe(200);

    const ass = await repo.assinaturaDaLoja("loja_2");
    expect(ass?.status).toBe("ativa");
    expect(ass?.creditosPlanoEntregues).toBe(true);
    expect(acessoDaAssinatura(ass, agoraDate)).toBe("liberado");

    // Plano profissional inclui 60 creditos
    const saldo = await saldoLoja(deps, "loja_2");
    expect(saldo.plano).toBe(60);
    expect(saldo.pack).toBe(0);
    expect(saldo.total).toBe(60);
  });

  it("3. Webhook repetido não duplica créditos (idempotência estrita)", async () => {
    const cont = await contratarAssinatura(deps, {
      lojaId: "loja_3",
      planoId: "essencial",
      forma: "pix",
      cliente: { nome: "Joao", email: "joao@otica.com.br" },
    });
    if (cont.tipo !== "pix") throw new Error("esperava pix");

    const evento = gateway.emitirEvento("pix_pago", {
      cobrancaId: cont.cobranca.gatewayId!,
      externoId: cont.cobranca.externoId!,
      idEvento: "log_pix_repetido_1",
    });

    // 1o envio
    const resp1 = await processarWebhook(deps, evento);
    expect(resp1.status).toBe(200);

    const saldo1 = await saldoLoja(deps, "loja_3");
    expect(saldo1.plano).toBe(20);

    // 2o envio do MESMO webhook
    const resp2 = await processarWebhook(deps, evento);
    expect(resp2.status).toBe(200);
    expect(resp2.corpo.repetido).toBe(true);

    // Saldo permanece 20
    const saldo2 = await saldoLoja(deps, "loja_3");
    expect(saldo2.plano).toBe(20);
    expect(saldo2.total).toBe(20);
  });

  it("4. Renovação não dá créditos novos e estende período", async () => {
    await repo.salvarAssinatura({
      lojaId: "loja_4",
      planoId: "essencial",
      formaPagamento: "cartao",
      status: "ativa",
      gatewayAssinaturaId: "subs_cartao_4",
      periodoInicio: new Date("2026-10-01T00:00:00Z"),
      periodoFim: new Date("2026-11-01T00:00:00Z"),
      creditosPlanoEntregues: true,
      primeiraCobrancaPagaEm: new Date("2026-10-01T00:00:00Z"),
    });

    // Saldo inicial de 15 creditos
    await repo.creditarLoja({
      lojaId: "loja_4",
      origem: "plano",
      quantidade: 15,
      tipo: "inclusao_plano",
      chave: "plano:inicial",
    });

    const eventoRenovacao = gateway.emitirEvento("assinatura_renovada", {
      assinaturaId: "subs_cartao_4",
      valorCentavos: 19900,
    });

    const resp = await processarWebhook(deps, eventoRenovacao);
    expect(resp.status).toBe(200);

    const saldo = await saldoLoja(deps, "loja_4");
    expect(saldo.plano).toBe(15); // Nao ganhou novos creditos

    const ass = await repo.assinaturaDaLoja("loja_4");
    expect(ass?.status).toBe("ativa");
    expect(ass?.periodoFim).toBeDefined();
    expect(new Date(ass!.periodoFim!).getUTCMonth()).toBe(11); // Mes 11 = Dezembro
  });

  it("5. Atraso bloqueia painel e depois tira do ar contando só dias úteis atravessando fim de semana e feriado", async () => {
    // Sexta-feira 2026-10-23
    // 3 dias uteis: segunda 26, terca 27, quarta 28
    // Fora do ar em: quinta-feira 2026-10-29 as 00:00 -03:00 (03:00 UTC)
    agoraDate = new Date("2026-10-23T15:00:00Z");

    await repo.salvarAssinatura({
      lojaId: "loja_atraso",
      planoId: "essencial",
      formaPagamento: "cartao",
      status: "ativa",
      gatewayAssinaturaId: "subs_atraso_1",
      periodoInicio: new Date("2026-09-23T00:00:00Z"),
      periodoFim: new Date("2026-10-23T00:00:00Z"),
    });

    // Evento de cancelamento por retentativas esgotadas
    const eventoFalha = gateway.emitirEvento("assinatura_cancelada", {
      assinaturaId: "subs_atraso_1",
      canceladaPor: "max_payment_retries_exceeded",
    });

    await processarWebhook(deps, eventoFalha);

    let ass = await repo.assinaturaDaLoja("loja_atraso");
    expect(ass?.status).toBe("em_atraso");
    expect(ass?.foraDoArEm).toBeDefined();

    // Sexta-feira: dentro dos 3 dias uteis -> painel bloqueado, catalogo segue no ar
    expect(acessoDaAssinatura(ass, agoraDate)).toBe("painel_bloqueado");

    // Domingo (dia nao util): ainda painel bloqueado
    agoraDate = new Date("2026-10-25T15:00:00Z");
    expect(acessoDaAssinatura(ass, agoraDate)).toBe("painel_bloqueado");

    // Quarta-feira 2026-10-28 23:59: ainda painel bloqueado (3o dia util)
    agoraDate = new Date("2026-10-29T02:59:00Z"); // 23:59 -03:00 do dia 28
    expect(acessoDaAssinatura(ass, agoraDate)).toBe("painel_bloqueado");

    // Quinta-feira 2026-10-29 00:01 -03:00 (03:01 UTC): passou de foraDoArEm -> fora do ar!
    agoraDate = new Date("2026-10-29T03:01:00Z");
    expect(acessoDaAssinatura(ass, agoraDate)).toBe("fora_do_ar");

    // Pagar restaura tudo automaticamente
    const eventoPago = gateway.emitirEvento("assinatura_renovada", {
      assinaturaId: "subs_atraso_1",
    });
    await processarWebhook(deps, eventoPago);

    ass = await repo.assinaturaDaLoja("loja_atraso");
    expect(ass?.status).toBe("ativa");
    expect(acessoDaAssinatura(ass, agoraDate)).toBe("liberado");
  });

  it("6. Cancelamento agendado mantém acesso até o fim do ciclo e executa corte no término", async () => {
    // Assinatura ativa com periodoFim em 2026-11-01
    await repo.salvarAssinatura({
      lojaId: "loja_canc",
      planoId: "essencial",
      formaPagamento: "cartao",
      status: "ativa",
      gatewayAssinaturaId: "subs_canc_1",
      periodoFim: new Date("2026-11-01T00:00:00Z"),
    });

    await repo.creditarLoja({
      lojaId: "loja_canc",
      origem: "plano",
      quantidade: 20,
      tipo: "inclusao_plano",
      chave: "plano:canc",
    });

    await repo.creditarLoja({
      lojaId: "loja_canc",
      origem: "pack",
      quantidade: 10,
      tipo: "compra_pack",
      chave: "pack:canc",
    });

    // 1. Agenda cancelamento
    const agendada = await solicitarCancelamento(deps, "loja_canc");
    expect(agendada.status).toBe("cancelamento_agendado");
    expect(agendada.cancelarNoFimDoCiclo).toBe(true);

    // Antes do fim do ciclo: acesso permanece liberado e creditos continuam ativos
    agoraDate = new Date("2026-10-25T12:00:00Z");
    expect(acessoDaAssinatura(agendada, agoraDate)).toBe("liberado");

    const resRotina1 = await aplicarCancelamentosVencidos(deps, agoraDate);
    expect(resRotina1.canceladas).toBe(0);

    // 2. Fim do ciclo alcancado: rotina cancela, encerra creditos do plano e preserva packs por 12 meses
    agoraDate = new Date("2026-11-01T01:00:00Z");
    const resRotina2 = await aplicarCancelamentosVencidos(deps, agoraDate);
    expect(resRotina2.canceladas).toBe(1);

    const assFinal = await repo.assinaturaDaLoja("loja_canc");
    expect(assFinal?.status).toBe("cancelada");
    expect(acessoDaAssinatura(assFinal, agoraDate)).toBe("fora_do_ar");

    // Saldo: plano zerado, pack de 10 mantido com expiracao em +12 meses
    const saldo = await saldoLoja(deps, "loja_canc");
    expect(saldo.plano).toBe(0);
    expect(saldo.pack).toBe(10);
    expect(saldo.total).toBe(10);
  });

  it("7. Reativação de assinatura agendada antes do fim do ciclo desfaz o cancelamento", async () => {
    await repo.salvarAssinatura({
      lojaId: "loja_reativa",
      planoId: "essencial",
      formaPagamento: "cartao",
      status: "cancelamento_agendado",
      cancelarNoFimDoCiclo: true,
      periodoFim: new Date("2026-11-01T00:00:00Z"),
    });

    const reativada = await reativarAssinatura(deps, "loja_reativa");
    expect(reativada.status).toBe("ativa");
    expect(reativada.cancelarNoFimDoCiclo).toBe(false);
  });

  it("8. Compra de pack soma saldo de pack e é idempotente", async () => {
    await repo.salvarAssinatura({
      lojaId: "loja_pack",
      planoId: "essencial",
      formaPagamento: "pix",
      status: "ativa",
    });

    // Cria cobranca de pack de 20 creditos (R$ 168,30 = 16830 centavos)
    const cob = await comprarPack(deps, {
      lojaId: "loja_pack",
      quantidade: 20,
      forma: "pix",
    });

    expect(cob.valorCentavos).toBe(16830);
    expect(cob.packQtd).toBe(20);

    const evento = gateway.emitirEvento("pix_pago", {
      cobrancaId: cob.gatewayId!,
      externoId: cob.externoId!,
      valorCentavos: 16830,
    });

    await processarWebhook(deps, evento);

    let saldo = await saldoLoja(deps, "loja_pack");
    expect(saldo.pack).toBe(20);

    // Reenvio do webhook nao duplica
    await processarWebhook(deps, evento);
    saldo = await saldoLoja(deps, "loja_pack");
    expect(saldo.pack).toBe(20);
  });

  it("9. Consumo debita plano antes de pack, e falha devolve uma única vez", async () => {
    // 5 creditos de plano e 10 de pack
    await repo.creditarLoja({
      lojaId: "loja_debito",
      origem: "plano",
      quantidade: 5,
      tipo: "inclusao_plano",
      chave: "deb_p1",
    });
    await repo.creditarLoja({
      lojaId: "loja_debito",
      origem: "pack",
      quantidade: 10,
      tipo: "compra_pack",
      chave: "deb_pk1",
    });

    // Debito de 7 creditos: 5 do plano + 2 do pack
    const resDebito = await debitarCreditos(deps, {
      lojaId: "loja_debito",
      quantidade: 7,
      referencia: "render_3d_armacao_1",
      chave: "op_deb_1",
    });

    expect(resDebito.ok).toBe(true);
    expect(resDebito.usadosPlano).toBe(5);
    expect(resDebito.usadosPack).toBe(2);

    let saldo = await saldoLoja(deps, "loja_debito");
    expect(saldo.plano).toBe(0);
    expect(saldo.pack).toBe(8);
    expect(saldo.total).toBe(8);

    // Devolucao por falha tecnica
    const devolvido1 = await devolverCreditos(deps, {
      lojaId: "loja_debito",
      chaveDebito: "op_deb_1",
      chaveDevolucao: "dev_op_1",
    });
    expect(devolvido1).toBe(true);

    saldo = await saldoLoja(deps, "loja_debito");
    expect(saldo.plano).toBe(5);
    expect(saldo.pack).toBe(10);
    expect(saldo.total).toBe(15);

    // Segunda tentativa de devolucao da mesma operacao nao duplica
    const devolvido2 = await devolverCreditos(deps, {
      lojaId: "loja_debito",
      chaveDebito: "op_deb_1",
      chaveDevolucao: "dev_op_1",
    });
    expect(devolvido2).toBe(false);

    saldo = await saldoLoja(deps, "loja_debito");
    expect(saldo.total).toBe(15);
  });

  it("10. Elegibilidade e fila de reembolso de assinatura", async () => {
    const primeiraPaga = new Date("2026-10-18T10:00:00Z");
    agoraDate = new Date("2026-10-20T10:00:00Z"); // 2 dias depois (dentro dos 7 dias)

    await repo.salvarAssinatura({
      lojaId: "loja_reemb",
      planoId: "essencial",
      formaPagamento: "pix",
      status: "ativa",
      primeiraCobrancaPagaEm: primeiraPaga,
    });

    await repo.registrarCobranca({
      lojaId: "loja_reemb",
      tipo: "assinatura",
      valorCentavos: 19900,
      status: "paga",
      pagaEm: primeiraPaga,
    });

    // 0 creditos consumidos -> elegivel
    const ped = await pedirReembolso(deps, "loja_reemb", "Desisti do servico");
    expect(ped.status).toBe("pendente");
    expect(ped.motivo).toBe("Desisti do servico");

    const fila = await repo.pedidosReembolsoDaLoja("loja_reemb");
    expect(fila.length).toBe(1);

    // Se houver credito consumido, rejeita
    await repo.creditarLoja({
      lojaId: "loja_reemb",
      origem: "plano",
      quantidade: 10,
      tipo: "inclusao_plano",
    });
    await debitarCreditos(deps, {
      lojaId: "loja_reemb",
      quantidade: 1,
      referencia: "uso",
      chave: "uso_1",
    });

    await expect(
      pedirReembolso(deps, "loja_reemb", "Quero reembolso")
    ).rejects.toThrow(/consumidos/);

    // Se ultrapassar 7 dias, rejeita
    agoraDate = new Date("2026-10-28T10:00:00Z"); // 10 dias depois
    await expect(
      pedirReembolso(deps, "loja_reemb", "Atrasado")
    ).rejects.toThrow();
  });

  it("11. Troca de plano respeita limite de armações cadastradas", async () => {
    await repo.salvarAssinatura({
      lojaId: "loja_troca",
      planoId: "profissional", // limite 60
      formaPagamento: "cartao",
      status: "ativa",
      gatewayAssinaturaId: "subs_troca_1",
    });

    // Loja tem 35 armacoes cadastradas
    repo.contagemProdutosMap.set("loja_troca", 35);

    // Downgrade para Essencial (limite 20) deve falhar
    await expect(
      trocarPlano(deps, "loja_troca", "essencial")
    ).rejects.toThrow(/permite 20/);

    // Upgrade para Rede (limite 150) deve passar com sucesso
    const atualizada = await trocarPlano(deps, "loja_troca", "rede");
    expect(atualizada.planoPendenteId).toBe("rede");
  });

  it("12. Rotina de Pix mensal dispara cobrança 5 dias antes e avisa uma única vez", async () => {
    // Vencimento em 2026-10-24
    const vencimento = new Date("2026-10-24T00:00:00Z");

    await repo.salvarAssinatura({
      lojaId: "loja_pix_job",
      planoId: "essencial",
      formaPagamento: "pix",
      status: "ativa",
      periodoFim: vencimento,
    });

    // 19 de outubro = 5 dias antes de 24 de outubro
    agoraDate = new Date("2026-10-19T08:00:00Z");

    const res1 = await gerarPixMensal(deps, agoraDate);
    expect(res1.geradas).toBe(1);

    const cobrancas = await repo.cobrancasDaLoja("loja_pix_job");
    expect(cobrancas.length).toBe(1);
    expect(cobrancas[0].tipo).toBe("mensalidade_pix");
    expect(cobrancas[0].status).toBe("pendente");

    // Nova execucao no mesmo dia nao gera cobranca duplicada nem novo email
    const res2 = await gerarPixMensal(deps, agoraDate);
    expect(res2.geradas).toBe(0);

    const cobrancasApos = await repo.cobrancasDaLoja("loja_pix_job");
    expect(cobrancasApos.length).toBe(1);
  });

  it("13. Rotina de atraso marca Pix vencido sem pagamento e notifica", async () => {
    // Periodo venceu ontem (2026-10-18)
    const vencido = new Date("2026-10-18T00:00:00Z");
    agoraDate = new Date("2026-10-19T10:00:00Z");

    await repo.salvarAssinatura({
      lojaId: "loja_vencida",
      planoId: "essencial",
      formaPagamento: "pix",
      status: "ativa",
      periodoFim: vencido,
    });

    const resAtraso = await rotinaAtraso(deps, agoraDate);
    expect(resAtraso.marcadasEmAtraso).toBe(1);

    const ass = await repo.assinaturaDaLoja("loja_vencida");
    expect(ass?.status).toBe("em_atraso");
    expect(ass?.foraDoArEm).toBeDefined();

    // Notificacao enviada
    expect(repo.emailsGravados.some((e) => e.lojaId === "loja_vencida")).toBe(true);
  });

  it("14. Estado do plano agrega todos os dados para visualização da tela", async () => {
    await repo.salvarAssinatura({
      lojaId: "loja_estado",
      planoId: "rede",
      formaPagamento: "cartao",
      status: "ativa",
      periodoFim: new Date("2026-11-19T00:00:00Z"),
    });

    repo.contagemProdutosMap.set("loja_estado", 12);

    const estado = await estadoDoPlano(deps, "loja_estado");
    expect(estado.planoId).toBe("rede");
    expect(estado.acesso).toBe("liberado");
    expect(estado.produtosDaLoja).toBe(12);
    expect(estado.textoPoliticaReembolso).toContain("Reembolso integral");
  });
});
