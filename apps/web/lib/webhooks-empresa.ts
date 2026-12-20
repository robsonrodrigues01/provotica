// Webhooks da Empresa: cadastro, segredo, despacho e reenvio. O Console (ticket 10) chama estas funcoes.

import { createHmac } from 'node:crypto';
import {
  avancarVersaoSegredo,
  criarEntregasPendentes,
  inserirWebhook,
  listarEntregasWebhook,
  reabrirEntrega,
  registrarResultadoEntrega,
  reservarEntregas,
  selecionarWebhooks,
  type EntregaReservada,
  type EntregaWebhook,
  type WebhookEmpresa,
} from '@provotica/db';
import { EVENTOS_WEBHOOK, idPublicoJob3d, type AmbienteEmpresa, type EventoWebhook } from '@provotica/shared';
import { criarArmazenamento } from '@provotica/storage';
import { enviarWebhook, validarUrlWebhook } from './webhook-envio';

const LOTE = 20;

/**
 * O segredo e derivado, nao guardado: um vazamento do banco nao permite forjar assinaturas.
 * Trocar WEBHOOK_SIGNING_KEY troca o segredo de todos os endpoints.
 */
function segredoDoWebhook(webhookId: string, versao: number): string {
  const chave = process.env.WEBHOOK_SIGNING_KEY || (process.env.NODE_ENV === 'production' ? '' : 'chave-local-de-desenvolvimento');
  if (!chave) throw new Error('WEBHOOK_SIGNING_KEY nao configurada em producao');
  return `whsec_${createHmac('sha256', chave).update(`${webhookId}:${versao}`).digest('hex')}`;
}

export type WebhookListado = WebhookEmpresa & { segredoMascarado: string };

const mascarar = (w: WebhookEmpresa): WebhookListado => ({
  ...w,
  segredoMascarado: `whsec_••••${segredoDoWebhook(w.id, w.segredoVersao).slice(-4)}`,
});

/** O segredo completo so sai aqui e em rotacionarSegredoWebhook. */
export async function criarWebhook(
  empresaId: string,
  dados: { url: string; eventos: readonly string[]; ambiente: AmbienteEmpresa },
): Promise<{ ok: true; webhook: WebhookListado; segredo: string } | { ok: false; erro: 'url_invalida' | 'eventos_invalidos' }> {
  const url = validarUrlWebhook(dados.url.trim());
  if (!url) return { ok: false, erro: 'url_invalida' };
  const eventos = EVENTOS_WEBHOOK.filter((e) => dados.eventos.includes(e));
  if (eventos.length === 0 || eventos.length !== new Set(dados.eventos).size) return { ok: false, erro: 'eventos_invalidos' };
  segredoDoWebhook('', 0); // sem a chave mestra, falha antes de gravar
  const webhook = await inserirWebhook(empresaId, { url: url.href, eventos: eventos as EventoWebhook[], ambiente: dados.ambiente });
  return { ok: true, webhook: mascarar(webhook), segredo: segredoDoWebhook(webhook.id, webhook.segredoVersao) };
}

export async function listarWebhooks(empresaId: string, ambiente?: AmbienteEmpresa): Promise<WebhookListado[]> {
  return (await selecionarWebhooks(empresaId, ambiente)).map(mascarar);
}

/** O segredo anterior deixa de valer na hora. */
export async function rotacionarSegredoWebhook(empresaId: string, webhookId: string): Promise<{ segredo: string } | null> {
  const w = await avancarVersaoSegredo(empresaId, webhookId);
  return w && { segredo: segredoDoWebhook(w.id, w.segredoVersao) };
}

export function corpoDoWebhook({ tipo, dados }: Pick<EntregaReservada, 'tipo' | 'dados'>): string {
  const comum = { type: tipo, job_id: idPublicoJob3d(dados.job_id), sku: dados.sku };
  return JSON.stringify(
    tipo === 'job.done'
      ? { ...comum, glb_url: criarArmazenamento().urlPublica(dados.glb_chave!) }
      : { ...comum, reason: dados.motivo },
  );
}

/** Envia tudo o que esta vencido para a Empresa. Pode rodar em paralelo: cada entrega e reservada no banco. */
export async function despacharWebhooks(
  empresaId: string,
  opcoes: { enviar?: typeof enviarWebhook; ate?: number } = {},
): Promise<number> {
  const { enviar = enviarWebhook, ate = Date.now() + 40_000 } = opcoes;
  let enviadas = 0;
  while (Date.now() < ate) {
    const eventos = await criarEntregasPendentes(empresaId);
    const entregas = await reservarEntregas(empresaId, LOTE);
    if (eventos === 0 && entregas.length === 0) break;
    await Promise.all(
      entregas.map(async (e) => {
        const resultado = await enviar(e.url, corpoDoWebhook(e), segredoDoWebhook(e.webhookId, e.segredoVersao));
        await registrarResultadoEntrega(empresaId, e, resultado);
      }),
    );
    enviadas += entregas.length;
  }
  return enviadas;
}

/** Reenvio manual. null se a entrega nao existe nesta Empresa ou esta sendo enviada agora. */
export async function reenviarEntrega(
  empresaId: string,
  entregaId: string,
  enviar?: typeof enviarWebhook,
): Promise<EntregaWebhook | null> {
  if (!(await reabrirEntrega(empresaId, entregaId))) return null;
  await despacharWebhooks(empresaId, { enviar });
  return (await listarEntregasWebhook(empresaId, { entregaId }))[0] ?? null;
}
