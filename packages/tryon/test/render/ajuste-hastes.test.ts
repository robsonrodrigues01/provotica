/**
 * @provotica/tryon - test/render/ajuste-hastes.test.ts
 *
 * A haste gira na dobradica ate encostar do lado da cabeca, sem atravessar.
 * Regras: sem travessao e sem emoji.
 */

import { describe, expect, it } from 'vitest';
import {
  ABERTURA_MAX_RAD,
  FECHAMENTO_MAX_RAD,
  FOLGA_HASTE_MM,
  anguloAberturaHaste,
  larguraCabecaEm,
  type CabecaMm,
  type HasteMm,
} from '../../src/render/ajuste-hastes';

const haste: HasteMm = { hingeX: 70, hingeZ: 4, earX: 79, earZ: -105 };

/** Posicao x da ponta da haste depois de girar pelo angulo de abertura. */
function xNaOrelha(h: HasteMm, angulo: number): number {
  const dx = h.earX - h.hingeX;
  const dz = h.earZ - h.hingeZ;
  return h.hingeX + dx * Math.cos(angulo) - dz * Math.sin(angulo);
}

describe('larguraCabecaEm', () => {
  const cabeca: CabecaMm = { meiaLargura: 75, meiaProfundidade: 80, centroZ: -80 };
  it('e maxima no centro e zero fora da cabeca', () => {
    expect(larguraCabecaEm(cabeca, -80)).toBeCloseTo(75, 6);
    expect(larguraCabecaEm(cabeca, 10)).toBe(0);
  });
});

describe('anguloAberturaHaste', () => {
  it('cabeca larga: abre a haste ate ficar por fora com folga', () => {
    const cabeca: CabecaMm = { meiaLargura: 88, meiaProfundidade: 80, centroZ: -105 };
    const a = anguloAberturaHaste(haste, cabeca);
    expect(a).toBeGreaterThan(0);
    const alvo = larguraCabecaEm(cabeca, haste.earZ) + FOLGA_HASTE_MM;
    expect(xNaOrelha(haste, a)).toBeCloseTo(alvo, 1);
  });

  it('cabeca estreita: fecha a haste para encostar', () => {
    const cabeca: CabecaMm = { meiaLargura: 66, meiaProfundidade: 80, centroZ: -105 };
    const a = anguloAberturaHaste(haste, cabeca);
    expect(a).toBeLessThan(0);
    const alvo = larguraCabecaEm(cabeca, haste.earZ) + FOLGA_HASTE_MM;
    expect(xNaOrelha(haste, a)).toBeCloseTo(alvo, 1);
  });

  it('nunca deixa a haste dentro da cabeca no meio do caminho', () => {
    const cabeca: CabecaMm = { meiaLargura: 86, meiaProfundidade: 70, centroZ: -55 };
    const a = anguloAberturaHaste(haste, cabeca);
    for (let t = 0.1; t <= 1; t += 0.1) {
      const h: HasteMm = {
        ...haste,
        earX: haste.hingeX + (haste.earX - haste.hingeX) * t,
        earZ: haste.hingeZ + (haste.earZ - haste.hingeZ) * t,
      };
      const x = xNaOrelha(h, a);
      expect(x).toBeGreaterThanOrEqual(larguraCabecaEm(cabeca, h.earZ) - 0.01);
    }
  });

  it('respeita os limites de abertura e fechamento', () => {
    const enorme: CabecaMm = { meiaLargura: 200, meiaProfundidade: 80, centroZ: -80 };
    const minima: CabecaMm = { meiaLargura: 10, meiaProfundidade: 80, centroZ: -80 };
    expect(anguloAberturaHaste(haste, enorme)).toBeCloseTo(ABERTURA_MAX_RAD, 6);
    expect(anguloAberturaHaste(haste, minima)).toBeCloseTo(-FECHAMENTO_MAX_RAD, 6);
  });

  it('dados invalidos nao giram a haste', () => {
    const cabeca: CabecaMm = { meiaLargura: NaN, meiaProfundidade: 80, centroZ: -80 };
    expect(anguloAberturaHaste(haste, cabeca)).toBe(0);
  });
});
