/**
 * @provotica/tryon - test/motor/escala-iris.test.ts
 *
 * Testes da calibracao automatica pela iris portada da Otica Sao Jose.
 * Regras: sem travessao e sem emoji.
 */

import { describe, expect, it } from 'vitest';
import {
  EYE_MID_PRIOR_MM,
  EstimadorEscalaIris,
  MIRROR_VIEW_SCALE,
  aplicarEscalaPessoal,
  blendEyeMid,
  eyeMidFromIris,
} from '../../src/motor/escala-iris';
import type { PoseCabeca, ResultadoFace } from '../../src/tipos';

function criarRostoComIris(eyeMidPx: number, irisPx: number, largura = 640, altura = 480): ResultadoFace {
  const pontos = new Float32Array(478 * 3);
  const cx = largura / 2;
  const cy = altura / 2;
  const set = (i: number, x: number, y: number) => {
    pontos[i * 3] = x / largura;
    pontos[i * 3 + 1] = y / altura;
    pontos[i * 3 + 2] = 0;
  };
  const lx = cx - eyeMidPx / 2;
  const rx = cx + eyeMidPx / 2;
  // Cantos dos olhos
  set(33, lx - 14, cy);
  set(133, lx + 14, cy);
  set(362, rx - 14, cy);
  set(263, rx + 14, cy);
  // Bordas horizontais da iris
  set(469, lx - irisPx / 2, cy);
  set(471, lx + irisPx / 2, cy);
  set(474, rx - irisPx / 2, cy);
  set(476, rx + irisPx / 2, cy);
  return {
    pontos,
    matriz: null,
    larguraFrame: largura,
    alturaFrame: altura,
    instanteMs: 100,
    inferenciaMs: 10,
  };
}

describe('escala pessoal pela iris', () => {
  it('calcula distancia entre centros dos olhos usando diametro de 11,7 mm da iris', () => {
    // 10 px de iris -> 1.17 mm/px; 52 px entre olhos -> ~60.84 mm
    const rosto = criarRostoComIris(52, 10);
    const mm = eyeMidFromIris(rosto.pontos, rosto.larguraFrame, rosto.alturaFrame);
    expect(mm).not.toBeNull();
    expect(mm!).toBeCloseTo(60.84, 1);
  });

  it('rejeita iris muito pequena (< 6 px)', () => {
    const rosto = criarRostoComIris(30, 5);
    expect(eyeMidFromIris(rosto.pontos, rosto.larguraFrame, rosto.alturaFrame)).toBeNull();
  });

  it('acumula 15 leituras frontais antes de marcar pronto e devolve mediana combinada', () => {
    const est = new EstimadorEscalaIris();
    const rosto = criarRostoComIris(58, 10); // ~67.86 mm -> blend ~65.5 mm
    const poseFrontal: PoseCabeca = {
      posicao: [320, 240, 0],
      rotacao: [0, 0, 0, 1],
      escala: 2,
      instanteMs: 100,
    };

    for (let i = 0; i < 14; i++) {
      est.registrar(rosto, poseFrontal);
    }
    expect(est.pronto).toBe(false);
    expect(est.eyeMidMm()).toBe(EYE_MID_PRIOR_MM);

    est.registrar(rosto, poseFrontal);
    expect(est.pronto).toBe(true);
    expect(est.eyeMidMm()).toBeCloseTo(blendEyeMid(67.86), 1);
  });

  it('aplica escala pessoal e preserva escalaCabeca original para o oclusor', () => {
    const pose: PoseCabeca = {
      posicao: [320, 240, 0],
      rotacao: [0, 0, 0, 1],
      escala: 2.0,
      instanteMs: 100,
    };
    const ajustada = aplicarEscalaPessoal(pose, 63, MIRROR_VIEW_SCALE);
    expect(ajustada.escalaCabeca).toBe(2.0);
    expect(ajustada.escala).toBeCloseTo(2.0 * MIRROR_VIEW_SCALE, 5);
  });
});
