// Contrato publico da API 3D v1 que nao depende de servidor: ambiente, angulos das fotos e id do job.

import { ROTULO_POSICAO, type PosicaoFoto } from './cadastro-guiado';

export type AmbienteEmpresa = 'live' | 'test';
export type TipoChaveApi = 'secreta' | 'publicavel';

export const EVENTOS_WEBHOOK = ['job.done', 'job.failed'] as const;
export type EventoWebhook = (typeof EVENTOS_WEBHOOK)[number];

export type AnguloFoto = PosicaoFoto | 'tres_quartos';

/** Angulo de cada arquivo `photos`, pela ordem de envio. Os 3 primeiros sao obrigatorios. */
export const ANGULOS_API: readonly AnguloFoto[] = [
  'frente',
  'lateral_esquerda',
  'tres_quartos',
  'lateral_direita',
  'tras',
  'cima',
];
export const ANGULOS_API_OBRIGATORIOS = ANGULOS_API.slice(0, 3);

export const ROTULO_ANGULO: Record<AnguloFoto, string> = { ...ROTULO_POSICAO, tres_quartos: 'Três quartos' };

export function idPublicoJob3d(id: string): string {
  return `job_${id.replace(/-/g, '')}`;
}

export function idInternoJob3d(idPublico: string): string | null {
  const m = /^job_([0-9a-f]{8})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{12})$/.exec(idPublico);
  return m ? m.slice(1).join('-') : null;
}

/** Vai no caminho da URL, entao barra e controle ficam de fora. */
export function validarSku(sku: string): boolean {
  return /^[^\p{C}/\\]{1,100}$/u.test(sku) && sku === sku.trim() && !/^\.+$/.test(sku);
}

/** Dominio da allowlist: so o host, sem protocolo, porta ou caminho. Devolve null se for invalido. */
export function normalizarDominio(valor: string): string | null {
  const d = valor.trim().toLowerCase();
  if (d.length > 253 || /^[\d.]+$/.test(d)) return null;
  return /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/.test(d) ? d : null;
}
