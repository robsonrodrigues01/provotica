// Job 3D: maquina de estados, checklist de qualidade e prazo. Sem dependencias (roda no navegador).

export const STATUS_JOB_3D = ['queued', 'processing', 'review', 'done', 'failed'] as const;
export type StatusJob3d = (typeof STATUS_JOB_3D)[number];

/** Quem pede a transicao: o pipeline de geracao ou um Operador interno. */
export type AutorJob3d = 'sistema' | 'operador_interno';

const TRANSICOES: Record<StatusJob3d, readonly StatusJob3d[]> = {
  queued: ['processing'],
  processing: ['review', 'failed'],
  review: ['done', 'failed'],
  done: [],
  failed: [],
};

/** So o Operador interno tira um job de review. O banco repete a regra (migration 019). */
export function podeTransicionarJob3d(de: StatusJob3d, para: StatusJob3d, autor: AutorJob3d): boolean {
  if (!TRANSICOES[de].includes(para)) return false;
  return de !== 'review' || autor === 'operador_interno';
}

export const CHECKLIST_QA = [
  { id: 'proporcao', rotulo: 'Proporção e escala' },
  { id: 'cor', rotulo: 'Cor e acabamento' },
  { id: 'hastes', rotulo: 'Hastes no rosto de teste' },
  { id: 'lentes', rotulo: 'Lentes sem artefatos' },
] as const;

export type ChecklistQa = Record<(typeof CHECKLIST_QA)[number]['id'], boolean>;

export type RevisaoJob3d =
  | { decisao: 'aprovar'; checklist: ChecklistQa }
  | { decisao: 'reprovar'; motivo: string };

export function validarRevisaoJob3d(corpo: unknown): { ok: true; revisao: RevisaoJob3d } | { ok: false; erro: string } {
  const c = (corpo ?? {}) as { decisao?: unknown; checklist?: unknown; motivo?: unknown };
  if (c.decisao === 'aprovar') {
    const marcado = (c.checklist ?? {}) as Record<string, unknown>;
    if (!CHECKLIST_QA.every((i) => marcado[i.id] === true)) {
      return { ok: false, erro: 'Marque os 4 itens do checklist para aprovar' };
    }
    const checklist = Object.fromEntries(CHECKLIST_QA.map((i) => [i.id, true])) as ChecklistQa;
    return { ok: true, revisao: { decisao: 'aprovar', checklist } };
  }
  if (c.decisao === 'reprovar') {
    const motivo = typeof c.motivo === 'string' ? c.motivo.trim() : '';
    if (!motivo) return { ok: false, erro: 'Informe o motivo da reprovação' };
    if (motivo.length > 500) return { ok: false, erro: 'O motivo deve ter no máximo 500 caracteres' };
    return { ok: true, revisao: { decisao: 'reprovar', motivo } };
  }
  return { ok: false, erro: 'Decisão inválida' };
}

export function rotuloPrazoJob3d(prazoEm: string | Date, agora: Date = new Date()): string {
  const restante = new Date(prazoEm).getTime() - agora.getTime();
  if (restante <= 0) return 'Atrasado';
  return `Vence em ${Math.ceil(restante / 3_600_000)} h`;
}
