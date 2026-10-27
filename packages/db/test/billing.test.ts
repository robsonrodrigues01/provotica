/**
 * Testes do modulo de cobranca, assinaturas e creditos: packages/db/test/billing.test.ts
 *
 * Casos cobertos (conforme docs/historico/BRIEFING-F5.md e docs/historico/tarefas-f5/Cofre5.md):
 * 1. Idempotencia de creditar e de webhook_eventos
 * 2. Debitar plano antes de pack
 * 3. Saldo insuficiente
 * 4. Devolver uma vez so
 * 5. Encerrar plano perde o do plano e guarda o pack com expira_em +12 meses
 * 6. Expirar packs
 * 7. 25 debitos concorrentes nao passam do saldo (Promise.all sobre debitarCreditos)
 * 8. RLS: loja A nao ve extrato, assinatura, cobrancas nem pedidos da B
 *    (SELECT e tentativa de INSERT pelo papel do app falham)
 * 9. Papel do app nao executa as funcoes atomicas
 * 10. Operacoes administrativas e rotinas (salvar/atualizar assinatura e cobrancas, avisos, emails)
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import dns from "node:dns";

if (typeof dns.setDefaultResultOrder === "function") {
  dns.setDefaultResultOrder("ipv4first");
}

import {
  getSqlOwner,
  withLoja,
  closeAll,
  reintentarConexao,
  saldoDaLoja,
  extratoDaLoja,
  assinaturaDaLoja,
  cobrancasDaLoja,
  pedidosReembolsoDaLoja,
  creditarLoja,
  debitarCreditos,
  devolverCreditos,
  encerrarCreditosDoPlano,
  expirarPacksVencidos,
  salvarAssinatura,
  atualizarAssinatura,
  registrarCobranca,
  atualizarCobranca,
  buscarCobrancaPorGatewayId,
  buscarCobrancaPorExternoId,
  buscarCobrancaPorId,
  registrarEventoWebhook,
  marcarEventoProcessado,
  criarPedidoReembolso,
  registrarAviso,
  gravarEmailSaida,
  listarAssinaturasParaRotina,
  contarCreditosConsumidos,
  ErroLoja,
} from "../src/index";

const prefixo = `test-f5-${Date.now().toString(36)}`;

const lojaPrincipalId = randomUUID();
const lojaCanceladaId = randomUUID();
const lojaExpiradaId = randomUUID();
const lojaConcorrenteId = randomUUID();
const lojaAId = randomUUID();
const lojaBId = randomUUID();

const todasLojas = [
  { id: lojaPrincipalId, slug: `${prefixo}-principal`, nome: "Loja Principal", plano: "profissional", whatsapp: "11999990101" },
  { id: lojaCanceladaId, slug: `${prefixo}-cancelada`, nome: "Loja Cancelada", plano: "essencial", whatsapp: "11999990102" },
  { id: lojaExpiradaId, slug: `${prefixo}-expirada`, nome: "Loja Expirada", plano: "essencial", whatsapp: "11999990103" },
  { id: lojaConcorrenteId, slug: `${prefixo}-concorrente`, nome: "Loja Concorrente", plano: "rede", whatsapp: "11999990104" },
  { id: lojaAId, slug: `${prefixo}-a`, nome: "Loja A", plano: "essencial", whatsapp: "11999990105" },
  { id: lojaBId, slug: `${prefixo}-b`, nome: "Loja B", plano: "profissional", whatsapp: "11999990106" },
];

const webhooksCriados: string[] = [];

describe("Cobranca, Assinaturas e Creditos (@provotica/db)", () => {
  beforeAll(async () => {
    const owner = getSqlOwner();
    await reintentarConexao(async () => {
      await owner`
        INSERT INTO lojas (id, slug, nome, plano, whatsapp)
        VALUES ${owner(todasLojas.map((l) => [l.id, l.slug, l.nome, l.plano, l.whatsapp]))}
      `;
    });
  }, 120000);

  afterAll(async () => {
    const owner = getSqlOwner();
    const ids = todasLojas.map((l) => l.id);
    await reintentarConexao(async () => {
      await owner`DELETE FROM emails_saida WHERE loja_id = ANY(${ids})`;
      await owner`DELETE FROM avisos WHERE loja_id = ANY(${ids})`;
      await owner`DELETE FROM reembolso_pedidos WHERE loja_id = ANY(${ids})`;
      await owner`DELETE FROM creditos_movimentos WHERE loja_id = ANY(${ids})`;
      await owner`DELETE FROM cobrancas WHERE loja_id = ANY(${ids})`;
      await owner`DELETE FROM assinaturas WHERE loja_id = ANY(${ids})`;
      await owner`DELETE FROM configuracoes_loja WHERE loja_id = ANY(${ids})`;
      await owner`DELETE FROM lojas WHERE id = ANY(${ids})`;

      if (webhooksCriados.length > 0) {
        await owner`DELETE FROM webhook_eventos WHERE id = ANY(${webhooksCriados})`;
      }
    });
    await closeAll();
  }, 120000);

  describe("1. Idempotencia de creditar e de webhook_eventos", () => {
    it("credita creditos de plano e rejeita chave repetida sem duplicar saldo", async () => {
      const chave = `plano:teste-${prefixo}-1`;
      const primeiraVez = await creditarLoja(
        lojaPrincipalId,
        "plano",
        20,
        "inclusao_plano",
        "primeira_assinatura",
        chave,
      );
      expect(primeiraVez).toBe(true);

      const segundaVez = await creditarLoja(
        lojaPrincipalId,
        "plano",
        20,
        "inclusao_plano",
        "primeira_assinatura",
        chave,
      );
      expect(segundaVez).toBe(false);

      const saldo = await saldoDaLoja(lojaPrincipalId);
      expect(saldo.plano).toBe(20);
      expect(saldo.pack).toBe(0);
      expect(saldo.total).toBe(20);
    });

    it("registra evento de webhook idempotente e marca como processado", async () => {
      const eventoId = `log_${prefixo}_1`;
      webhooksCriados.push(eventoId);

      const primeiroRegistro = await registrarEventoWebhook(eventoId, "assinatura_ativada");
      expect(primeiroRegistro).toBe(true);

      const segundoRegistro = await registrarEventoWebhook(eventoId, "assinatura_ativada");
      expect(segundoRegistro).toBe(false);

      await marcarEventoProcessado(eventoId, "processado_com_sucesso");

      const owner = getSqlOwner();
      const rows = await owner<{ processado_em: Date | null; resultado: string | null }[]>`
        SELECT processado_em, resultado FROM webhook_eventos WHERE id = ${eventoId}
      `;
      expect(rows.length).toBe(1);
      expect(rows[0].processado_em).not.toBeNull();
      expect(rows[0].resultado).toBe("processado_com_sucesso");
    });
  });

  describe("2. Debitar plano antes de pack", () => {
    it("consome do plano primeiro e usa pack quando o plano se esgota", async () => {
      // Adiciona 10 creditos de pack
      const packChave = `pack:teste-${prefixo}-1`;
      await creditarLoja(lojaPrincipalId, "pack", 10, "compra_pack", "compra_avulsa", packChave);

      // Saldo antes: 20 plano + 10 pack = 30 total
      let saldo = await saldoDaLoja(lojaPrincipalId);
      expect(saldo.plano).toBe(20);
      expect(saldo.pack).toBe(10);
      expect(saldo.total).toBe(30);

      // Debito 1: 5 creditos (deve usar apenas plano)
      const debito1 = await debitarCreditos(
        lojaPrincipalId,
        5,
        "geracao_3d_1",
        `debito:${prefixo}:1`,
      );
      expect(debito1.ok).toBe(true);
      expect(debito1.usadosPlano).toBe(5);
      expect(debito1.usadosPack).toBe(0);

      saldo = await saldoDaLoja(lojaPrincipalId);
      expect(saldo.plano).toBe(15);
      expect(saldo.pack).toBe(10);

      // Debito 2: 18 creditos (deve usar 15 do plano restante e 3 do pack)
      const debito2 = await debitarCreditos(
        lojaPrincipalId,
        18,
        "geracao_3d_2",
        `debito:${prefixo}:2`,
      );
      expect(debito2.ok).toBe(true);
      expect(debito2.usadosPlano).toBe(15);
      expect(debito2.usadosPack).toBe(3);

      saldo = await saldoDaLoja(lojaPrincipalId);
      expect(saldo.plano).toBe(0);
      expect(saldo.pack).toBe(7);
      expect(saldo.total).toBe(7);

      // Idempotencia do debito com a mesma chave: devolve os mesmos usados sem debitar novamente
      const debito2Repetido = await debitarCreditos(
        lojaPrincipalId,
        18,
        "geracao_3d_2",
        `debito:${prefixo}:2`,
      );
      expect(debito2Repetido.ok).toBe(true);
      expect(debito2Repetido.usadosPlano).toBe(15);
      expect(debito2Repetido.usadosPack).toBe(3);

      saldo = await saldoDaLoja(lojaPrincipalId);
      expect(saldo.plano).toBe(0);
      expect(saldo.pack).toBe(7);
    });
  });

  describe("3. Saldo insuficiente", () => {
    it("lanca erro saldo_insuficiente e mantem saldo inalterado", async () => {
      const saldoAntes = await saldoDaLoja(lojaPrincipalId);
      expect(saldoAntes.total).toBe(7);

      await expect(
        debitarCreditos(lojaPrincipalId, 10, "geracao_3d_excessiva", `debito:${prefixo}:falha`),
      ).rejects.toThrow();

      const saldoDepois = await saldoDaLoja(lojaPrincipalId);
      expect(saldoDepois.total).toBe(7);
      expect(saldoDepois.plano).toBe(0);
      expect(saldoDepois.pack).toBe(7);
    });
  });

  describe("4. Devolver uma vez so", () => {
    it("devolve para a mesma origem do debito e so permite uma devolucao", async () => {
      // Faz um debito de 2 creditos (usara pack, pois plano esta zerado)
      const chaveDebito = `debito:${prefixo}:alvo-dev`;
      const deb = await debitarCreditos(lojaPrincipalId, 2, "job-dev", chaveDebito);
      expect(deb.usadosPlano).toBe(0);
      expect(deb.usadosPack).toBe(2);

      let saldo = await saldoDaLoja(lojaPrincipalId);
      expect(saldo.pack).toBe(5);

      // Primeira devolucao: deve restaurar 2 creditos de pack
      const dev1 = await devolverCreditos(lojaPrincipalId, chaveDebito, `dev:${prefixo}:1`);
      expect(dev1).toBe(true);

      saldo = await saldoDaLoja(lojaPrincipalId);
      expect(saldo.pack).toBe(7);

      // Segunda tentativa com mesma chave de devolucao: retorna false
      const devRepetidaChave = await devolverCreditos(lojaPrincipalId, chaveDebito, `dev:${prefixo}:1`);
      expect(devRepetidaChave).toBe(false);

      // Terceira tentativa com chave de devolucao diferente para o mesmo debito: retorna false
      const devOutraChave = await devolverCreditos(lojaPrincipalId, chaveDebito, `dev:${prefixo}:2`);
      expect(devOutraChave).toBe(false);

      saldo = await saldoDaLoja(lojaPrincipalId);
      expect(saldo.pack).toBe(7);
    });
  });

  describe("5. Encerrar plano perde o do plano e guarda o pack com expira_em +12 meses", () => {
    it("zera creditos de plano e atualiza expira_em dos packs sem data de expiracao", async () => {
      // Credita 10 plano e 5 pack na lojaCancelada
      await creditarLoja(lojaCanceladaId, "plano", 10, "inclusao_plano", "inicial", `plano:${prefixo}:canc`);
      await creditarLoja(lojaCanceladaId, "pack", 5, "compra_pack", "compra", `pack:${prefixo}:canc`);

      let saldo = await saldoDaLoja(lojaCanceladaId);
      expect(saldo.plano).toBe(10);
      expect(saldo.pack).toBe(5);

      const chaveEncerramento = `encerramento:${prefixo}:1`;
      await encerrarCreditosDoPlano(lojaCanceladaId, chaveEncerramento);

      saldo = await saldoDaLoja(lojaCanceladaId);
      expect(saldo.plano).toBe(0);
      expect(saldo.pack).toBe(5);
      expect(saldo.total).toBe(5);

      // Confere se o movimento de pack ganhou expira_em de aproximadamente 12 meses no futuro
      const owner = getSqlOwner();
      const movsPack = await owner<{ expira_em: Date | null }[]>`
        SELECT expira_em
        FROM creditos_movimentos
        WHERE loja_id = ${lojaCanceladaId}::uuid AND origem = 'pack'
      `;
      expect(movsPack.length).toBeGreaterThan(0);
      expect(movsPack[0].expira_em).not.toBeNull();

      const diffDias = (movsPack[0].expira_em!.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
      expect(diffDias).toBeGreaterThan(360);
      expect(diffDias).toBeLessThan(370);

      // Idempotencia: chamar novamente com a mesma chave nao altera o saldo
      await encerrarCreditosDoPlano(lojaCanceladaId, chaveEncerramento);
      saldo = await saldoDaLoja(lojaCanceladaId);
      expect(saldo.plano).toBe(0);
      expect(saldo.pack).toBe(5);
    });
  });

  describe("6. Expirar packs", () => {
    it("zera packs vencidos no banco atraves da rotina expirarPacksVencidos", async () => {
      // Credita 8 creditos de pack ja com expira_em no passado (1 dia atras)
      const ontem = new Date(Date.now() - 24 * 60 * 60 * 1000);
      await creditarLoja(
        lojaExpiradaId,
        "pack",
        8,
        "compra_pack",
        "pack_antigo",
        `pack:${prefixo}:expirado`,
        ontem,
      );

      let saldo = await saldoDaLoja(lojaExpiradaId);
      expect(saldo.pack).toBe(8);

      const expirados = await expirarPacksVencidos(new Date());
      expect(expirados).toBeGreaterThanOrEqual(8);

      saldo = await saldoDaLoja(lojaExpiradaId);
      expect(saldo.pack).toBe(0);
      expect(saldo.total).toBe(0);

      // Extrato registra movimento do tipo expiracao_pack
      const extrato = await extratoDaLoja(lojaExpiradaId);
      const movExpiracao = extrato.find((m) => m.tipo === "expiracao_pack");
      expect(movExpiracao).toBeDefined();
      expect(movExpiracao?.quantidade).toBe(-8);

      // Executar novamente nao expira nada a mais
      const expiradosSegundaVez = await expirarPacksVencidos(new Date());
      expect(expiradosSegundaVez).toBe(0);
    });
  });

  describe("7. 25 debitos concorrentes nao passam do saldo", () => {
    it("serializa operacoes via lock garantindo que exatamente 10 tenham sucesso", async () => {
      // Credita exatamente 10 creditos de plano
      await creditarLoja(lojaConcorrenteId, "plano", 10, "inclusao_plano", "inicial", `plano:${prefixo}:conc`);

      const saldoInicial = await saldoDaLoja(lojaConcorrenteId);
      expect(saldoInicial.total).toBe(10);

      // Dispara 25 chamadas concorrentes para debitar 1 credito cada
      const promessas = Array.from({ length: 25 }, (_, i) =>
        debitarCreditos(
          lojaConcorrenteId,
          1,
          `job_conc_${i}`,
          `debito:${prefixo}:conc:${i}`,
        ),
      );

      const resultados = await Promise.allSettled(promessas);

      const sucessos = resultados.filter((r) => r.status === "fulfilled");
      const falhas = resultados.filter((r) => r.status === "rejected");

      expect(sucessos.length).toBe(10);
      expect(falhas.length).toBe(15);

      const saldoFinal = await saldoDaLoja(lojaConcorrenteId);
      expect(saldoFinal.plano).toBe(0);
      expect(saldoFinal.pack).toBe(0);
      expect(saldoFinal.total).toBe(0);
    });
  });

  describe("8. RLS: loja A nao ve extrato, assinatura, cobrancas nem pedidos da B", () => {
    let cobrancaBId: string;

    beforeAll(async () => {
      // Prepara dados completos na Loja B
      await creditarLoja(lojaBId, "plano", 50, "inclusao_plano", "ref_b", `plano:${prefixo}:b`);

      await salvarAssinatura({
        lojaId: lojaBId,
        planoId: "profissional",
        formaPagamento: "cartao",
        status: "ativa",
        periodoInicio: new Date(),
        periodoFim: new Date(Date.now() + 30 * 86400000),
      });

      const cobranca = await registrarCobranca({
        lojaId: lojaBId,
        tipo: "assinatura",
        valorCentavos: 29900,
        status: "paga",
        pagaEm: new Date(),
        gatewayId: `gw_${prefixo}_b`,
        externoId: `ext_${prefixo}_b`,
      });
      cobrancaBId = cobranca.id;

      await criarPedidoReembolso({
        lojaId: lojaBId,
        cobrancaId: cobrancaBId,
        motivo: "Desistencia no prazo de 7 dias",
      });
    }, 60000);

    it("loja A nao enxerga dados da Loja B via funcoes de leitura com RLS", async () => {
      const extratoA = await extratoDaLoja(lojaAId);
      expect(extratoA.some((m) => m.lojaId === lojaBId)).toBe(false);

      const assA = await assinaturaDaLoja(lojaAId);
      expect(assA?.lojaId).not.toBe(lojaBId);

      const cobrancasA = await cobrancasDaLoja(lojaAId);
      expect(cobrancasA.some((c) => c.lojaId === lojaBId)).toBe(false);

      const pedidosA = await pedidosReembolsoDaLoja(lojaAId);
      expect(pedidosA.some((p) => p.lojaId === lojaBId)).toBe(false);
    });

    it("loja A nao consegue selecionar dados da Loja B por query direta sob RLS", async () => {
      await withLoja(lojaAId, async (sql) => {
        const assRows = await sql`SELECT * FROM assinaturas WHERE loja_id = ${lojaBId}::uuid`;
        expect(assRows.length).toBe(0);

        const cobRows = await sql`SELECT * FROM cobrancas WHERE loja_id = ${lojaBId}::uuid`;
        expect(cobRows.length).toBe(0);

        const movRows = await sql`SELECT * FROM creditos_movimentos WHERE loja_id = ${lojaBId}::uuid`;
        expect(movRows.length).toBe(0);

        const pedRows = await sql`SELECT * FROM reembolso_pedidos WHERE loja_id = ${lojaBId}::uuid`;
        expect(pedRows.length).toBe(0);
      });
    });

    it("tentativa de INSERT pelo papel provotica_app falha (sem permissao de escrita)", async () => {
      await expect(
        withLoja(lojaAId, async (sql) => {
          await sql`INSERT INTO assinaturas (loja_id, plano_id, forma_pagamento, status) VALUES (${lojaAId}::uuid, 'essencial', 'cartao', 'ativa')`;
        }),
      ).rejects.toThrow(/permission denied/i);

      await expect(
        withLoja(lojaAId, async (sql) => {
          await sql`INSERT INTO cobrancas (loja_id, tipo, valor_centavos, status) VALUES (${lojaAId}::uuid, 'assinatura', 1000, 'pendente')`;
        }),
      ).rejects.toThrow(/permission denied/i);

      await expect(
        withLoja(lojaAId, async (sql) => {
          await sql`INSERT INTO creditos_movimentos (loja_id, origem, tipo, quantidade) VALUES (${lojaAId}::uuid, 'plano', 'inclusao_plano', 10)`;
        }),
      ).rejects.toThrow(/permission denied/i);
    });
  });

  describe("9. Papel do app nao executa as funcoes atomicas", () => {
    it("revogacoes de EXECUTE bloqueiam provotica_app", async () => {
      await expect(
        withLoja(lojaAId, async (sql) => {
          await sql`SELECT creditos_creditar(${lojaAId}::uuid, 'plano', 10, 'inclusao_plano', 'ref', 'chk', null)`;
        }),
      ).rejects.toThrow(/permission denied/i);

      await expect(
        withLoja(lojaAId, async (sql) => {
          await sql`SELECT creditos_debitar(${lojaAId}::uuid, 1, 'ref', 'chk')`;
        }),
      ).rejects.toThrow(/permission denied/i);

      await expect(
        withLoja(lojaAId, async (sql) => {
          await sql`SELECT creditos_devolver(${lojaAId}::uuid, 'deb', 'dev')`;
        }),
      ).rejects.toThrow(/permission denied/i);

      await expect(
        withLoja(lojaAId, async (sql) => {
          await sql`SELECT creditos_encerrar_plano(${lojaAId}::uuid, 'chk')`;
        }),
      ).rejects.toThrow(/permission denied/i);

      await expect(
        withLoja(lojaAId, async (sql) => {
          await sql`SELECT creditos_expirar_packs(now())`;
        }),
      ).rejects.toThrow(/permission denied/i);

      await expect(
        withLoja(lojaAId, async (sql) => {
          await sql`SELECT creditos_saldo(${lojaAId}::uuid)`;
        }),
      ).rejects.toThrow(/permission denied/i);
    });
  });

  describe("10. Gestao de cobrancas, assinaturas, avisos e rotinas", () => {
    it("salva, atualiza e busca assinaturas e cobrancas", async () => {
      // Salva assinatura da Loja A
      const ass = await salvarAssinatura({
        lojaId: lojaAId,
        planoId: "essencial",
        formaPagamento: "pix",
        status: "aguardando_pagamento",
      });
      expect(ass.status).toBe("aguardando_pagamento");
      expect(ass.formaPagamento).toBe("pix");

      // Atualiza assinatura
      const assAtivada = await atualizarAssinatura(lojaAId, {
        status: "ativa",
        periodoFim: new Date(Date.now() + 30 * 86400000),
      });
      expect(assAtivada?.status).toBe("ativa");

      // Registra cobranca Pix
      const cobPix = await registrarCobranca({
        lojaId: lojaAId,
        tipo: "mensalidade_pix",
        valorCentavos: 19900,
        status: "pendente",
        gatewayId: `gw_pix_${prefixo}_1`,
        externoId: `ext_pix_${prefixo}_1`,
        brCode: "000201...",
      });
      expect(cobPix.status).toBe("pendente");

      // Busca cobranca por gateway_id e por externo_id
      const buscadaGw = await buscarCobrancaPorGatewayId(`gw_pix_${prefixo}_1`);
      expect(buscadaGw?.id).toBe(cobPix.id);

      const buscadaExt = await buscarCobrancaPorExternoId(`ext_pix_${prefixo}_1`);
      expect(buscadaExt?.id).toBe(cobPix.id);

      const buscadaId = await buscarCobrancaPorId(cobPix.id);
      expect(buscadaId?.id).toBe(cobPix.id);

      // Atualiza cobranca para paga
      const cobPaga = await atualizarCobranca(cobPix.id, {
        status: "paga",
        pagaEm: new Date(),
      });
      expect(cobPaga?.status).toBe("paga");
      expect(cobPaga?.pagaEm).not.toBeNull();

      // Avisos: idempotente por loja, tipo e referencia
      const primeiroAviso = await registrarAviso(lojaAId, "pix_gerado", "ciclo_1");
      expect(primeiroAviso).toBe(true);

      const segundoAviso = await registrarAviso(lojaAId, "pix_gerado", "ciclo_1");
      expect(segundoAviso).toBe(false);

      // Emails de saida
      const emailId = await gravarEmailSaida({
        lojaId: lojaAId,
        para: "cliente@otica.com.br",
        assunto: "Sua cobranca Pix chegou",
        corpo: "Pague seu Pix para continuar usando o catalogo.",
      });
      expect(typeof emailId).toBe("string");

      // Listar assinaturas para rotina
      const rotinas = await listarAssinaturasParaRotina();
      const minhaLoja = rotinas.find((r) => r.lojaId === lojaAId);
      expect(minhaLoja).toBeDefined();

      // Contar creditos consumidos
      const consumidos = await contarCreditosConsumidos(lojaPrincipalId);
      expect(consumidos).toBeGreaterThan(0);
    });
  });
});
