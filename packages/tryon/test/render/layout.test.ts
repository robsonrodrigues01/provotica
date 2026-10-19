/**
 * @provotica/tryon - test/render/layout.test.ts
 *
 * Testes unitarios das funcoes matematicas de layout 3D, recuo e oclusao.
 * Regras: sem travessao e sem emoji.
 */

import { describe, expect, it } from 'vitest';
import {
  calculateGlasses3DLayout,
  calculateOccluderDimensions,
  farTempleOpacity,
  frontWrapZ,
  posicaoDaPonte,
  rotacaoDeRoll,
  shouldHideGlasses,
  templePoint,
  templeVisibleMm,
  EAR_REST_Y_MM,
  EAR_REST_Z_MM,
  FRAME_LOWER_MM,
  FRONT_PLANE_Z,
  FRONT_WRAP_MM,
} from '../../src/render/layout';

describe('layout matematico de renderizacao', () => {
  it('posicaoDaPonte extrai o marco 168 em pixels com precisao', () => {
    const pontos = new Float32Array(478 * 3);
    pontos[168 * 3] = 0.5;
    pontos[168 * 3 + 1] = 0.4;
    pontos[168 * 3 + 2] = -0.02;

    const p = posicaoDaPonte(pontos, 640, 480);
    expect(p).not.toBeNull();
    expect(p!.x).toBeCloseTo(320);
    expect(p!.y).toBeCloseTo(192);
    expect(p!.z).toBeCloseTo(-12.8);
  });

  it('posicaoDaPonte retorna null para dados invalidos ou incompletos', () => {
    expect(posicaoDaPonte([], 640, 480)).toBeNull();
    expect(posicaoDaPonte(new Float32Array(10), 640, 480)).toBeNull();
    expect(posicaoDaPonte(new Float32Array(478 * 3), 0, 480)).toBeNull();
  });

  it('rotacaoDeRoll extrai o angulo de inclinacao lateral a partir do quaternion', () => {
    // Identidade
    expect(rotacaoDeRoll([0, 0, 0, 1])).toBeCloseTo(0);

    // Rotacao de +45 graus em Z (roll)
    const angulo = Math.PI / 4;
    const qz = Math.sin(angulo / 2);
    const qw = Math.cos(angulo / 2);
    expect(rotacaoDeRoll([0, 0, qz, qw])).toBeCloseTo(angulo);

    // Rotacao de -30 graus em Z
    const anguloNeg = -Math.PI / 6;
    const qzNeg = Math.sin(anguloNeg / 2);
    const qwNeg = Math.cos(anguloNeg / 2);
    expect(rotacaoDeRoll([0, 0, qzNeg, qwNeg])).toBeCloseTo(anguloNeg);
  });

  it('frontWrapZ calcula recuo curvado nas extremidades da armacao', () => {
    // Centro do rosto (miolo reto)
    expect(frontWrapZ(0)).toBe(0);
    expect(frontWrapZ(0.1)).toBe(0);
    expect(frontWrapZ(-0.25)).toBe(0);

    // Pontas dobradas para tras (-wrapMm)
    expect(frontWrapZ(0.5)).toBeCloseTo(-FRONT_WRAP_MM);
    expect(frontWrapZ(-0.5)).toBeCloseTo(-FRONT_WRAP_MM);

    // Transicao suave entre centro e borda
    const meio = frontWrapZ(0.39);
    expect(meio).toBeLessThan(0);
    expect(meio).toBeGreaterThan(-FRONT_WRAP_MM);
  });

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

  it('templePoint gera coordenadas congruentes da dobradica ate a orelha', () => {
    const pInicio = templePoint(0, 1, 145, 0, 145);
    expect(pInicio.x).toBe(0);
    expect(pInicio.y).toBe(0);
    expect(pInicio.z).toBe(0);

    const pFim = templePoint(1, 1, 145, 4, 145);
    expect(pFim.x).toBe(3);
    expect(pFim.y).toBeCloseTo(-4);
    expect(pFim.z).toBe(-145);
  });

  it('calculateOccluderDimensions fornece dimensoes anatomicas consistentes', () => {
    const occ = calculateOccluderDimensions(63);
    expect(occ.radiusX).toBeGreaterThan(60);
    expect(occ.radiusY).toBeGreaterThan(80);
    expect(occ.radiusZ).toBeGreaterThan(70);
    expect(occ.offsetZ).toBeLessThan(0);
  });

  it('calculateGlasses3DLayout computa layout coerente em pixels', () => {
    const layout = calculateGlasses3DLayout(
      {
        frontWidthMm: 140,
        templeLengthMm: 145,
        frontImageAspect: 0.35,
        sideImageAspect: 0.15,
      },
      2.0
    );

    expect(layout.frontWidth).toBe(280);
    expect(layout.frontHeight).toBeCloseTo(98);
    expect(layout.templeLength).toBe(290);
    expect(layout.leftTemplePosition.x).toBe(-140);
    expect(layout.rightTemplePosition.x).toBe(140);
    expect(layout.templeCenterZ).toBe(-145);
  });

  it('shouldHideGlasses respeita o tempo maximo de retencao de pose', () => {
    expect(shouldHideGlasses(0, 1000)).toBe(true);
    expect(shouldHideGlasses(1000, 1100, 300)).toBe(false);
    expect(shouldHideGlasses(1000, 1350, 300)).toBe(true);
  });

  it('constantes do espaco da armacao obedecem aos padroes da fase 4', () => {
    expect(FRONT_PLANE_Z).toBe(8);
    expect(FRAME_LOWER_MM).toBe(2);
    expect(EAR_REST_Y_MM).toBe(-2);
    expect(EAR_REST_Z_MM).toBe(-105);
    expect(FRONT_WRAP_MM).toBe(9);
  });
});
