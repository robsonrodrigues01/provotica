// packages/billing/src/servicos/webhook.ts
// Processamento de webhooks do AbacatePay com autenticidade, idempotencia e maquina de estados

import { foraDoArEm } from "@provotica/shared";
import { PLANOS, type PlanoId } from "../planos";
import { proximoPeriodo } from "../dominio";
import {
  atrasoAviso,
  creditosEntregues,
  pagamentoConfirmado,
} from "../mensagens";
import { interpretarEvento, verificarWebhook } from "../gateway/webhook";
import type { Dependencias } from "./deps";

export interface RequisicaoWebhook {
  corpoCru: string;
  headers: Record<string, string | string[] | undefined>;
  query: Record<string, string | string[] | undefined> | URLSearchParams;
}

export interface RespostaWebhook {
  status: number;
  corpo: Record<string, any>;
}

export async function processarWebhook(
  deps: Dependencias,
  requisicao: RequisicaoWebhook
): Promise<RespostaWebhook> {
  const { corpoCru, headers, query } = requisicao;

  // 1. Verificacao de autenticidade (webhookSecret na query + HMAC-SHA256 no header)
  const checagem = verificarWebhook({
    corpoCru,
    headers,
    query,
    segredo: deps.webhookSecret,
    chavePublica: deps.chavePublicaWebhook,
  });

  if (!checagem.ok) {
    return {
      status: 401,
      corpo: { erro: "webhook_invalido", motivo: checagem.motivo },
    };
  }

  // 2. Parse do corpo cru
  let json: any;
  try {
    json = JSON.parse(corpoCru);
  } catch (err) {
    return {
      status: 400,
      corpo: { erro: "json_invalido" },
    };
  }

  const evento = interpretarEvento(json);
  const idEvento = evento.idEvento;

  // 3. Idempotencia pelo ID do evento (log_...)
  const novoEvento = await deps.repo.registrarEventoWebhook(idEvento, evento.tipo);
  if (!novoEvento) {
    if (typeof deps.repo.buscarEventoWebhook === "function") {
      const eventoExistente = await deps.repo.buscarEventoWebhook(idEvento);
      if (eventoExistente && eventoExistente.resultado === "sucesso") {
        return {
          status: 200,
          corpo: { ok: true, repetido: true },
        };
      }
    } else {
      return {
        status: 200,
        corpo: { ok: true, repetido: true },
      };
    }
  }

  const agora = deps.agora();

  // 4. Maquina de estados e despacho de regras de negocio
  try {
    switch (evento.tipo) {
      case "assinatura_ativada": {
        const assinaturaId = evento.assinaturaId;
        const cobrancaId = evento.cobrancaId;

        // Localiza cobranca correspondente se houver
        let cobranca = cobrancaId
          ? await deps.repo.buscarCobrancaPorGatewayId(cobrancaId)
          : null;
        if (!cobranca && cobrancaId) {
          cobranca = await deps.repo.buscarCobrancaPorId(cobrancaId);
        }
        if (!cobranca && evento.externoId) {
          cobranca = await deps.repo.buscarCobrancaPorExternoId(evento.externoId);
        }

        let lojaId =
          cobranca?.lojaId ||
          (evento.bruto as any)?.data?.metadata?.lojaId ||
          (evento.externoId && evento.externoId.length === 36 ? evento.externoId : null);
        let assinatura = null;

        if (lojaId) {
          assinatura = await deps.repo.assinaturaDaLoja(lojaId);
        } else if (assinaturaId) {
          // Busca pelas rotinas ativas
          const assinaturas = await deps.repo.listarAssinaturasParaRotina(agora);
          assinatura =
            assinaturas.find((a) => a.gatewayAssinaturaId === assinaturaId) ?? null;
          if (assinatura) {
            lojaId = assinatura.lojaId;
          }
        }

        if (lojaId && !cobranca) {
          const cobrancas = await deps.repo.cobrancasDaLoja(lojaId);
          cobranca = cobrancas.find((c) => c.status === "pendente") ?? null;
        }

        if (assinatura && lojaId) {
          const primeiraVez =
            !assinatura.primeiraCobrancaPagaEm || !assinatura.creditosPlanoEntregues;
          const periodoInicio = primeiraVez ? agora : (assinatura.periodoInicio ?? agora);
          const periodoFim = primeiraVez
            ? proximoPeriodo(periodoInicio, "cartao")
            : (assinatura.periodoFim ?? proximoPeriodo(periodoInicio, "cartao"));

          await deps.repo.atualizarAssinatura(lojaId, {
            status: "ativa",
            gatewayAssinaturaId: assinatura.gatewayAssinaturaId || assinaturaId || undefined,
            periodoInicio,
            periodoFim,
            proximaCobrancaEm: periodoFim,
            primeiraCobrancaPagaEm: assinatura.primeiraCobrancaPagaEm ?? agora,
            creditosPlanoEntregues: true,
            atrasoDesde: null,
            foraDoArEm: null,
          });

          if (cobranca && cobranca.status !== "paga") {
            await deps.repo.atualizarCobranca(cobranca.id, {
              status: "paga",
              pagaEm: agora,
            });
          }

          // Creditos do plano sao entregues UMA unica vez
          if (primeiraVez) {
            const plano = PLANOS[assinatura.planoId as PlanoId];
            if (plano && plano.creditosInclusos > 0) {
              await deps.repo.creditarLoja({
                lojaId,
                origem: "plano",
                quantidade: plano.creditosInclusos,
                tipo: "inclusao_plano",
                referencia: `Assinatura ${plano.nome}`,
                chave: `plano:${assinatura.id}`,
              });
            }
          }

          const planoInfo = PLANOS[assinatura.planoId as PlanoId];
          await deps.notificador.enviarEmail({
            lojaId,
            ...pagamentoConfirmado({ plano: planoInfo?.nome }),
            tipo: "pagamento_confirmado",
            referencia: `ativada:${assinatura.id}`,
          });
        }
        break;
      }

      case "assinatura_renovada": {
        const assinaturaId = evento.assinaturaId;
        const lojaIdMeta = (evento.bruto as any)?.data?.metadata?.lojaId;
        let assinatura = null;
        if (lojaIdMeta) {
          assinatura = await deps.repo.assinaturaDaLoja(lojaIdMeta);
        }
        if (!assinatura && assinaturaId) {
          const assinaturas = await deps.repo.listarAssinaturasParaRotina(agora);
          assinatura =
            assinaturas.find((a) => a.gatewayAssinaturaId === assinaturaId) ?? null;
        }

        if (assinatura) {
          if (assinatura.formaPagamento === "cartao") {
            const periodoInicio = assinatura.periodoFim
              ? new Date(assinatura.periodoFim)
              : agora;
            const periodoFim = proximoPeriodo(periodoInicio, "cartao");

            // Restaura caso estivesse em atraso e estende periodo
            await deps.repo.atualizarAssinatura(assinatura.lojaId, {
              status: "ativa",
              periodoInicio,
              periodoFim,
              proximaCobrancaEm: periodoFim,
              atrasoDesde: null,
              foraDoArEm: null,
            });
          }

          const planoInfo = PLANOS[assinatura.planoId as PlanoId];
          await deps.notificador.enviarEmail({
            lojaId: assinatura.lojaId,
            ...pagamentoConfirmado({ plano: planoInfo?.nome }),
            tipo: "renovacao_confirmada",
            referencia: `renovada:${idEvento}`,
          });
        }
        break;
      }

      case "assinatura_falhou": {
        const assinaturaId = evento.assinaturaId;
        const lojaIdMeta = (evento.bruto as any)?.data?.metadata?.lojaId;
        let assinatura = null;
        if (lojaIdMeta) {
          assinatura = await deps.repo.assinaturaDaLoja(lojaIdMeta);
        }
        if (!assinatura && assinaturaId) {
          const assinaturas = await deps.repo.listarAssinaturasParaRotina(agora);
          assinatura =
            assinaturas.find((a) => a.gatewayAssinaturaId === assinaturaId) ?? null;
        }

        if (assinatura) {
          await deps.notificador.enviarEmail({
            lojaId: assinatura.lojaId,
            assunto: "Falha na renovação da assinatura",
            texto:
              "Identificamos uma tentativa sem sucesso de cobrança da sua mensalidade. Novas tentativas automáticas serão realizadas nos próximos dias.",
            tipo: "assinatura_falhou",
            referencia: `falha:${idEvento}`,
          });
        }
        break;
      }

      case "assinatura_cancelada": {
        const assinaturaId = evento.assinaturaId;
        const lojaIdMeta = (evento.bruto as any)?.data?.metadata?.lojaId;
        let assinatura = null;
        if (lojaIdMeta) {
          assinatura = await deps.repo.assinaturaDaLoja(lojaIdMeta);
        }
        if (!assinatura && assinaturaId) {
          const assinaturas = await deps.repo.listarAssinaturasParaRotina(agora);
          assinatura =
            assinaturas.find((a) => a.gatewayAssinaturaId === assinaturaId) ?? null;
        }

        if (assinatura) {
          if (evento.canceladaPor === "max_payment_retries_exceeded") {
            // Cartao recusado apos esgotadas as tentativas: entra em atraso
            const atrasoDesde = agora;
            const dataForaDoAr = foraDoArEm(atrasoDesde, deps.calendario, 3);

            await deps.repo.atualizarAssinatura(assinatura.lojaId, {
              status: "em_atraso",
              atrasoDesde,
              foraDoArEm: dataForaDoAr,
            });

            await deps.notificador.enviarEmail({
              lojaId: assinatura.lojaId,
              ...atrasoAviso({ foraDoArEm: dataForaDoAr }),
              tipo: "atraso_cartao",
              referencia: `atraso_cartao:${assinatura.id}`,
            });
          } else {
            // Cancelamento efetivo
            await deps.repo.atualizarAssinatura(assinatura.lojaId, {
              status: "cancelada",
              canceladaEm: agora,
            });

            // Encerra creditos do plano e define expiracao de 12 meses nos packs
            await deps.repo.encerrarCreditosDoPlano(
              assinatura.lojaId,
              `cancelamento:${assinatura.id}`
            );
          }
        }
        break;
      }

      case "pix_pago": {
        let cobranca = evento.cobrancaId
          ? await deps.repo.buscarCobrancaPorGatewayId(evento.cobrancaId)
          : null;
        if (!cobranca && evento.cobrancaId) {
          cobranca = await deps.repo.buscarCobrancaPorId(evento.cobrancaId);
        }
        if (!cobranca && evento.externoId) {
          cobranca = await deps.repo.buscarCobrancaPorExternoId(evento.externoId);
        }
        const lojaIdPix = cobranca?.lojaId || (evento.bruto as any)?.data?.metadata?.lojaId;
        if (!cobranca && lojaIdPix) {
          const cobrancas = await deps.repo.cobrancasDaLoja(lojaIdPix);
          cobranca = cobrancas.find((c) => c.status === "pendente") ?? null;
        }

        if (cobranca) {
          const jaPaga = cobranca.status === "paga";
          if (!jaPaga) {
            await deps.repo.atualizarCobranca(cobranca.id, {
              status: "paga",
              pagaEm: agora,
            });
          }

          if (cobranca.tipo === "assinatura" || cobranca.tipo === "mensalidade_pix") {
            const assinatura = await deps.repo.assinaturaDaLoja(cobranca.lojaId);
            if (assinatura) {
              const periodoInicio = agora;
              const periodoFim = proximoPeriodo(periodoInicio, "pix");
              const primeiraVez =
                !assinatura.primeiraCobrancaPagaEm ||
                !assinatura.creditosPlanoEntregues;

              await deps.repo.atualizarAssinatura(cobranca.lojaId, {
                status: "ativa",
                periodoInicio,
                periodoFim,
                proximaCobrancaEm: periodoFim,
                primeiraCobrancaPagaEm:
                  assinatura.primeiraCobrancaPagaEm ?? agora,
                creditosPlanoEntregues: true,
                atrasoDesde: null,
                foraDoArEm: null,
              });

              if (primeiraVez) {
                const planoId = (cobranca.planoId || assinatura.planoId) as PlanoId;
                const plano = PLANOS[planoId];
                if (plano && plano.creditosInclusos > 0) {
                  await deps.repo.creditarLoja({
                    lojaId: cobranca.lojaId,
                    origem: "plano",
                    quantidade: plano.creditosInclusos,
                    tipo: "inclusao_plano",
                    referencia: `Assinatura ${plano.nome}`,
                    chave: `plano:${assinatura.id}`,
                  });
                }
              }

              const planoInfo = PLANOS[(cobranca.planoId || assinatura.planoId) as PlanoId];
              await deps.notificador.enviarEmail({
                lojaId: cobranca.lojaId,
                ...pagamentoConfirmado({ plano: planoInfo?.nome }),
                tipo: "pagamento_confirmado_pix",
                referencia: `pago:${cobranca.id}`,
              });
            }
          } else if (cobranca.tipo === "pack") {
            const quantidade = cobranca.packQtd || 1;
            const chavePack = `pack:${cobranca.id}`;

            await deps.repo.creditarLoja({
              lojaId: cobranca.lojaId,
              origem: "pack",
              quantidade,
              tipo: "compra_pack",
              referencia: `Pack de ${quantidade} créditos`,
              chave: chavePack,
            });

            await deps.notificador.enviarEmail({
              lojaId: cobranca.lojaId,
              ...creditosEntregues({ quantidade }),
              tipo: "pack_entregue",
              referencia: `pack_email:${cobranca.id}`,
            });
          }
        }
        break;
      }

      case "pix_reembolsado":
      case "pagamento_reembolsado": {
        let cobranca = evento.cobrancaId
          ? await deps.repo.buscarCobrancaPorGatewayId(evento.cobrancaId)
          : null;
        if (!cobranca && evento.externoId) {
          cobranca = await deps.repo.buscarCobrancaPorExternoId(evento.externoId);
        }

        if (cobranca) {
          await deps.repo.atualizarCobranca(cobranca.id, {
            status: "reembolsada",
          });
        }
        break;
      }

      default:
        // Evento ignorado
        break;
    }

    await deps.repo.marcarEventoProcessado(idEvento, "sucesso");
    return {
      status: 200,
      corpo: { ok: true, tipo: evento.tipo },
    };
  } catch (erroQualquer) {
    const erroMsg =
      erroQualquer instanceof Error ? erroQualquer.message : String(erroQualquer);
    await deps.repo.marcarEventoProcessado(idEvento, "erro", erroMsg);

    return {
      status: 500,
      corpo: { erro: "erro_processamento", mensagem: erroMsg },
    };
  }
}
