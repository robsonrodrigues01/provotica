import { describe, expect, it } from 'vitest';
import {
  STATUS_JOB_3D,
  podeTransicionarJob3d,
  rotuloPrazoJob3d,
  validarRevisaoJob3d,
} from '../src/job-3d';

const checklist = { proporcao: true, cor: true, hastes: true, lentes: true };

describe('Job 3D: maquina de estados', () => {
  it('permite so as transicoes validas, e sair de review e exclusivo do Operador interno', () => {
    const validas = (autor: 'sistema' | 'operador_interno') =>
      STATUS_JOB_3D.flatMap((de) =>
        STATUS_JOB_3D.filter((para) => podeTransicionarJob3d(de, para, autor)).map((para) => `${de}>${para}`),
      );
    const sistema = ['queued>processing', 'processing>review', 'processing>failed'];
    expect(validas('sistema')).toEqual(sistema);
    expect(validas('operador_interno')).toEqual([...sistema, 'review>done', 'review>failed']);
  });

  it('exige os 4 itens para aprovar e motivo para reprovar', () => {
    expect(validarRevisaoJob3d({ decisao: 'aprovar', checklist }).ok).toBe(true);
    expect(validarRevisaoJob3d({ decisao: 'aprovar', checklist: { ...checklist, lentes: false } }).ok).toBe(false);
    expect(validarRevisaoJob3d({ decisao: 'aprovar', checklist: { ...checklist, cor: 'sim' } }).ok).toBe(false);
    expect(validarRevisaoJob3d({ decisao: 'reprovar', motivo: '   ' }).ok).toBe(false);
    expect(validarRevisaoJob3d({ decisao: 'reprovar', motivo: ' haste torta ' })).toEqual({
      ok: true,
      revisao: { decisao: 'reprovar', motivo: 'haste torta' },
    });
    expect(validarRevisaoJob3d(null).ok).toBe(false);
  });

  it('mostra o prazo', () => {
    const agora = new Date('2026-01-01T12:00:00Z');
    expect(rotuloPrazoJob3d('2026-01-01T14:30:00Z', agora)).toBe('Vence em 3 h');
    expect(rotuloPrazoJob3d('2026-01-01T12:00:00Z', agora)).toBe('Atrasado');
  });
});
