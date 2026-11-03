/**
 * @provotica/tryon - test/render/sombra-contato.test.ts
 *
 * A luz que projeta a sombra acompanha a armacao e mantem a direcao da luz de
 * antes; o volume de sombra cobre a armacao inteira em qualquer escala.
 * Regras: sem travessao e sem emoji.
 */

import { describe, expect, it } from 'vitest';
import {
  DIRECAO_LUZ,
  OPACIDADE_SOMBRA,
  PROFUNDIDADE_SOMBRA_MM,
  RAIO_SOMBRA_MM,
  quadroDaSombra,
} from '../../src/render/sombra-contato';

describe('quadroDaSombra', () => {
  const centro = { x: 200, y: -300, z: 12 };

  it('a luz fica sempre na mesma direcao em relacao ao alvo', () => {
    for (const escala of [1, 2.5, 6]) {
      const q = quadroDaSombra(centro, escala);
      const dx = q.luz.x - q.alvo.x;
      const dy = q.luz.y - q.alvo.y;
      const dz = q.luz.z - q.alvo.z;
      const n = Math.hypot(dx, dy, dz);
      expect(dx / n).toBeCloseTo(DIRECAO_LUZ.x / Math.hypot(DIRECAO_LUZ.x, DIRECAO_LUZ.y, DIRECAO_LUZ.z), 6);
      expect(dy / n).toBeCloseTo(DIRECAO_LUZ.y / Math.hypot(DIRECAO_LUZ.x, DIRECAO_LUZ.y, DIRECAO_LUZ.z), 6);
    }
  });

  it('o alvo e o centro da armacao', () => {
    expect(quadroDaSombra(centro, 3).alvo).toEqual(centro);
  });

  it('o volume de sombra cresce com a escala e cobre o raio da armacao', () => {
    const pequeno = quadroDaSombra(centro, 1);
    const grande = quadroDaSombra(centro, 4);
    expect(pequeno.direita).toBeCloseTo(RAIO_SOMBRA_MM * 1, 6);
    expect(grande.direita).toBeCloseTo(RAIO_SOMBRA_MM * 4, 6);
    expect(grande.esquerda).toBe(-grande.direita);
    expect(grande.topo).toBe(-grande.base);
  });

  it('o plano de corte comeca antes da armacao e termina depois da profundidade', () => {
    const q = quadroDaSombra(centro, 2);
    const distancia = Math.hypot(q.luz.x - q.alvo.x, q.luz.y - q.alvo.y, q.luz.z - q.alvo.z);
    expect(q.perto).toBeGreaterThan(0);
    expect(q.perto).toBeLessThan(distancia);
    expect(q.longe).toBeGreaterThan(distancia + PROFUNDIDADE_SOMBRA_MM * 2 * 0.99);
  });

  it('escala invalida devolve volume minimo, nunca zero ou NaN', () => {
    for (const e of [0, -1, NaN]) {
      const q = quadroDaSombra(centro, e);
      expect(Number.isFinite(q.direita)).toBe(true);
      expect(q.direita).toBeGreaterThan(0);
    }
  });

  it('a sombra e sutil', () => {
    expect(OPACIDADE_SOMBRA).toBeGreaterThan(0.1);
    expect(OPACIDADE_SOMBRA).toBeLessThanOrEqual(0.4);
  });
});
