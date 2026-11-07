/**
 * @provotica/tryon - test/render/layout.test.ts
 *
 * Testes unitarios das funcoes matematicas de layout 3D, recuo e oclusao.
 * Regras: sem travessao e sem emoji.
 */

import { describe, expect, it } from 'vitest';
import {
  calculateOccluderDimensions,
  farTempleOpacity,
  templeVisibleMm,
  EAR_REST_Y_MM,
  EAR_REST_Z_MM,
  FRAME_LOWER_MM,
  FRONT_PLANE_Z,
} from '../../src/render/layout';

describe('layout matematico de renderizacao', () => {
  it('farTempleOpacity esconde a haste voltada para dentro do rosto', () => {
    // Rosto de frente: ambas as hastes visiveis
    expect(farTempleOpacity(1, 0)).toBe(1);
    expect(farTempleOpacity(-1, 0)).toBe(1);

    // Giro para a direita (yaw > 0): haste do lado esquerdo (side = 1) some
    expect(farTempleOpacity(1, 0.2)).toBe(0);
    expect(farTempleOpacity(-1, 0.2)).toBe(1);

    // Giro para a esquerda (yaw < 0): haste do lado direito (side = -1) some
    expect(farTempleOpacity(-1, -0.2)).toBe(0);
    expect(farTempleOpacity(1, -0.2)).toBe(1);
  });

  it('templeVisibleMm varia de 22 mm de frente ate ~252 mm ao girar', () => {
    expect(templeVisibleMm(0)).toBeCloseTo(22);
    expect(templeVisibleMm(0.5)).toBeGreaterThan(150);
    expect(templeVisibleMm(1.0)).toBeCloseTo(252);
  });

  it('calculateOccluderDimensions fornece dimensoes anatomicas consistentes', () => {
    const occ = calculateOccluderDimensions(63);
    expect(occ.radiusX).toBeGreaterThan(60);
    expect(occ.radiusY).toBeGreaterThan(80);
    expect(occ.radiusZ).toBeGreaterThan(70);
    expect(occ.offsetZ).toBeLessThan(0);
  });

  it('constantes do espaco da armacao obedecem aos padroes da fase 4', () => {
    expect(FRONT_PLANE_Z).toBe(8);
    expect(FRAME_LOWER_MM).toBe(2);
    expect(EAR_REST_Y_MM).toBe(-2);
    expect(EAR_REST_Z_MM).toBe(-105);
  });
});
