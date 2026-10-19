import { describe, it, expect } from 'vitest';
import {
  PosePresenter,
  MAX_POSE_AGE_MS,
  IDADE_MAXIMA_POSE_MS,
} from '../../src/motor/apresentacao';
import type { PoseCabeca } from '../../src/tipos';

describe('Apresentacao de pose (packages/tryon/src/motor/apresentacao.ts)', () => {
  const criarPose = (x = 100, instanteMs = 1000): PoseCabeca => ({
    posicao: [x, 150, 0],
    rotacao: [0, 0, 0, 1],
    escala: 1.0,
    instanteMs,
  });

  it('define idade maxima de 180 ms', () => {
    expect(MAX_POSE_AGE_MS).toBe(180);
    expect(IDADE_MAXIMA_POSE_MS).toBe(180);
  });

  it('retorna a pose recebida sem modificacao quando a idade e <= 180 ms', () => {
    const presenter = new PosePresenter();
    const pose = criarPose(120, 1000);
    presenter.registrar(pose);

    // Amostragens dentro do limite de 180 ms
    for (const delta of [0, 16, 33, 60, 120, 180]) {
      const amostra = presenter.obter(1000 + delta);
      expect(amostra).not.toBeNull();
      // ZERO extrapolacao: as coordenadas retornadas sao estritamente as da pose
      expect(amostra?.posicao[0]).toBe(120);
      expect(amostra?.instanteMs).toBe(1000);
    }
  });

  it('descarta pose com idade superior a 180 ms', () => {
    const presenter = new PosePresenter();
    const pose = criarPose(120, 1000);
    presenter.registrar(pose);

    // Idade 181 ms (> 180 ms) -> deve ser descartada (retorna null)
    expect(presenter.obter(1181)).toBeNull();
    expect(presenter.obter(1300)).toBeNull();
  });

  it('limpa o estado ao chamar reset ou limpar', () => {
    const presenter = new PosePresenter();
    presenter.registrar(criarPose(120, 1000));
    expect(presenter.obter(1050)).not.toBeNull();

    presenter.limpar();
    expect(presenter.obter(1050)).toBeNull();
  });
});
