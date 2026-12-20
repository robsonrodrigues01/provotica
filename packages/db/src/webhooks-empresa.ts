// Endpoints de webhook da Empresa e a fila de entregas, alimentada pela caixa de saida eventos_job_3d.

import type { AmbienteEmpresa, EventoWebhook } from "@provotica/shared";
import { getSqlOwner, reintentarConexao, withEmpresa } from "./connection";

export const MAX_TENTATIVAS_WEBHOOK = 5;

export interface WebhookEmpresa {
  id: string;
  ambiente: AmbienteEmpresa;
  url: string;
  eventos: EventoWebhook[];
  segredoVersao: number;
  criadoEm: string;
}

export interface EntregaWebhook {
  id: string;
  webhookId: string;
  url: string;
  ambiente: AmbienteEmpresa;
  tipo: EventoWebhook;
  jobId: string;
  sku: string;
  status: "pendente" | "entregue" | "falhou";
  tentativas: number;
  httpStatus: number | null;
  erro: string | null;
  proximaTentativaEm: string | null;
  ultimaTentativaEm: string | null;
  criadoEm: string;
}

export interface EntregaReservada {
  id: string;
  tentativa: number;
  webhookId: string;
  segredoVersao: number;
  url: string;
  tipo: EventoWebhook;
  dados: { job_id: string; sku: string; glb_chave: string | null; motivo: string | null };
}

interface WebhookRow {
  id: string;
  ambiente: AmbienteEmpresa;
  url: string;
  eventos: EventoWebhook[];
  segredo_versao: number;
  criado_em: Date;
}

const mapearWebhook = (r: WebhookRow): WebhookEmpresa => ({
  id: r.id,
  ambiente: r.ambiente,
  url: r.url,
  eventos: r.eventos,
  segredoVersao: r.segredo_versao,
  criadoEm: r.criado_em.toISOString(),
});

export async function inserirWebhook(
  empresaId: string,
  dados: { url: string; eventos: EventoWebhook[]; ambiente: AmbienteEmpresa },
): Promise<WebhookEmpresa> {
  return withEmpresa(empresaId, async (tx) => {
    const [row] = await tx<WebhookRow[]>`
      INSERT INTO empresa_webhooks (empresa_id, ambiente, url, eventos)
      VALUES (${empresaId}, ${dados.ambiente}, ${dados.url}, ${dados.eventos})
      RETURNING *
    `;
    return mapearWebhook(row);
  });
}

export async function selecionarWebhooks(empresaId: string, ambiente?: AmbienteEmpresa): Promise<WebhookEmpresa[]> {
  return withEmpresa(empresaId, async (tx) => {
    const rows = await tx<WebhookRow[]>`
      SELECT * FROM empresa_webhooks
      WHERE ${ambiente ?? null}::text IS NULL OR ambiente = ${ambiente ?? null}
      ORDER BY criado_em
    `;
    return rows.map(mapearWebhook);
  });
}

/** Remove o endpoint e o historico de entregas dele. */
export async function removerWebhook(empresaId: string, webhookId: string): Promise<boolean> {
  return withEmpresa(empresaId, async (tx) => {
    return (await tx`DELETE FROM empresa_webhooks WHERE id = ${webhookId} RETURNING id`).length > 0;
  });
}

export async function avancarVersaoSegredo(empresaId: string, webhookId: string): Promise<WebhookEmpresa | null> {
  return withEmpresa(empresaId, async (tx) => {
    const [row] = await tx<WebhookRow[]>`
      UPDATE empresa_webhooks SET segredo_versao = segredo_versao + 1 WHERE id = ${webhookId} RETURNING *
    `;
    return row ? mapearWebhook(row) : null;
  });
}

/** Historico de entregas, da mais nova para a mais antiga. */
export async function listarEntregasWebhook(
  empresaId: string,
  filtros: { webhookId?: string; entregaId?: string; ambiente?: AmbienteEmpresa; limite?: number } = {},
): Promise<EntregaWebhook[]> {
  const { webhookId = null, entregaId = null, ambiente = null } = filtros;
  const limite = Math.min(Math.max(filtros.limite ?? 50, 1), 200);
  return withEmpresa(empresaId, async (tx) => {
    const rows = await tx<
      (Omit<EntregaWebhook, "proximaTentativaEm" | "ultimaTentativaEm" | "criadoEm"> & {
        proxima: Date;
        ultima: Date | null;
        criado: Date;
      })[]
    >`
      SELECT d.id, d.webhook_id AS "webhookId", w.url, w.ambiente, e.tipo, e.job_id AS "jobId",
             e.dados->>'sku' AS sku, d.status, d.tentativas, d.http_status AS "httpStatus", d.erro,
             d.proxima_tentativa_em AS proxima, d.ultima_tentativa_em AS ultima, d.criado_em AS criado
      FROM empresa_webhook_entregas d
      JOIN empresa_webhooks w ON w.id = d.webhook_id
      JOIN eventos_job_3d e ON e.id = d.evento_id
      WHERE (${webhookId}::uuid IS NULL OR d.webhook_id = ${webhookId})
        AND (${entregaId}::uuid IS NULL OR d.id = ${entregaId})
        AND (${ambiente}::text IS NULL OR w.ambiente = ${ambiente})
      ORDER BY d.criado_em DESC
      LIMIT ${limite}
    `;
    return rows.map(({ proxima, ultima, criado, ...r }) => ({
      ...r,
      proximaTentativaEm: r.status === "pendente" ? proxima.toISOString() : null,
      ultimaTentativaEm: ultima?.toISOString() ?? null,
      criadoEm: criado.toISOString(),
    }));
  });
}

/** Eventos novos viram uma entrega por endpoint inscrito. Seguro com varios despachantes ao mesmo tempo. */
export async function criarEntregasPendentes(empresaId: string): Promise<number> {
  return withEmpresa(empresaId, async (tx) => {
    const r = await tx`
      WITH ev AS (
        SELECT e.id, e.empresa_id, e.tipo, j.ambiente
        FROM eventos_job_3d e JOIN jobs_3d j ON j.id = e.job_id
        WHERE e.processado_em IS NULL
        ORDER BY e.criado_em LIMIT 100
        FOR UPDATE OF e SKIP LOCKED
      ), novas AS (
        INSERT INTO empresa_webhook_entregas (empresa_id, webhook_id, evento_id)
        SELECT ev.empresa_id, w.id, ev.id
        FROM ev JOIN empresa_webhooks w
          ON w.empresa_id = ev.empresa_id AND w.ambiente = ev.ambiente AND ev.tipo = ANY(w.eventos)
        ON CONFLICT (webhook_id, evento_id) DO NOTHING
      )
      UPDATE eventos_job_3d SET processado_em = now() WHERE id IN (SELECT id FROM ev) RETURNING id
    `;
    return r.length;
  });
}

/**
 * Reserva entregas vencidas. A reserva ja conta a tentativa e agenda a proxima (1, 5, 25 e 125 min),
 * entao uma queda no meio do envio so atrasa a entrega.
 */
export async function reservarEntregas(empresaId: string, quantidade: number): Promise<EntregaReservada[]> {
  return withEmpresa(empresaId, async (tx) => {
    await tx`
      UPDATE empresa_webhook_entregas SET status = 'falhou', erro = coalesce(erro, 'interrompida')
      WHERE status = 'pendente' AND tentativas >= ${MAX_TENTATIVAS_WEBHOOK} AND proxima_tentativa_em <= now()
    `;
    return tx<EntregaReservada[]>`
      UPDATE empresa_webhook_entregas d
      SET tentativas = d.tentativas + 1,
          ultima_tentativa_em = now(),
          proxima_tentativa_em = now() + interval '1 minute' * power(5, d.tentativas)
      FROM empresa_webhooks w, eventos_job_3d e
      WHERE d.id IN (
          SELECT id FROM empresa_webhook_entregas
          WHERE status = 'pendente' AND proxima_tentativa_em <= now() AND tentativas < ${MAX_TENTATIVAS_WEBHOOK}
          ORDER BY proxima_tentativa_em LIMIT ${quantidade}
          FOR UPDATE SKIP LOCKED
        )
        AND w.id = d.webhook_id AND e.id = d.evento_id
      RETURNING d.id, d.tentativas AS tentativa, w.id AS "webhookId", w.segredo_versao AS "segredoVersao",
                w.url, e.tipo, e.dados
    `;
  });
}

/** Grava o resultado se a entrega ainda estiver nesta tentativa. */
export async function registrarResultadoEntrega(
  empresaId: string,
  entrega: Pick<EntregaReservada, "id" | "tentativa">,
  resultado: { httpStatus: number | null; erro: string | null },
): Promise<void> {
  const { httpStatus, erro } = resultado;
  const status = erro === null ? "entregue" : entrega.tentativa >= MAX_TENTATIVAS_WEBHOOK ? "falhou" : "pendente";
  await withEmpresa(empresaId, (tx) => tx`
    UPDATE empresa_webhook_entregas
    SET status = ${status}, http_status = ${httpStatus}, erro = ${erro}
    WHERE id = ${entrega.id} AND tentativas = ${entrega.tentativa} AND status = 'pendente'
  `);
}

/** Reenvio manual: volta para a fila com 5 tentativas novas. Um envio em andamento nao e duplicado. */
export async function reabrirEntrega(empresaId: string, entregaId: string): Promise<boolean> {
  return withEmpresa(empresaId, async (tx) => {
    const r = await tx`
      UPDATE empresa_webhook_entregas
      SET status = 'pendente', tentativas = 0, proxima_tentativa_em = now()
      WHERE id = ${entregaId} AND (status <> 'pendente' OR ultima_tentativa_em < now() - interval '30 seconds')
      RETURNING id
    `;
    return r.length > 0;
  });
}

/** Para o cron: quais Empresas tem trabalho parado. O trabalho em si roda por withEmpresa. */
export async function listarEmpresasComPendencias(): Promise<string[]> {
  return reintentarConexao(async () => {
    const rows = await getSqlOwner()<{ id: string }[]>`
      SELECT empresa_id AS id FROM eventos_job_3d WHERE processado_em IS NULL
      UNION SELECT empresa_id FROM empresa_webhook_entregas WHERE status = 'pendente' AND proxima_tentativa_em <= now()
      UNION SELECT empresa_id FROM jobs_3d
        WHERE (status = 'queued' AND criado_em < now() - interval '2 minutes')
           OR (status = 'processing' AND atualizado_em < now() - interval '10 minutes')
    `;
    return rows.map((r) => r.id);
  });
}
