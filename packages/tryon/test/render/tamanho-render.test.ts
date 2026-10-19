/**
 * @provotica/tryon - test/render/tamanho-render.test.ts
 *
 * Testes unitarios do calculo de resolucao do canvas de renderizacao.
 * Regras: sem travessao e sem emoji.
 */

import { describe, expect, it } from 'vitest';
import { dimensionarRender } from '../../src/render/tamanho-render';

describe('dimensionarRender', () => {
  it('retorna zero se a fonte possuir dimensoes invalidas', () => {
    expect(dimensionarRender(0, 480, 640, 480)).toEqual({ width: 0, height: 0 });
    expect(dimensionarRender(640, 0, 640, 480)).toEqual({ width: 0, height: 0 });
    expect(dimensionarRender(-100, 480, 640, 480)).toEqual({ width: 0, height: 0 });
  });

  it('calcula dimensoes com densidade de tela e cover proporcional', () => {
    const dim = dimensionarRender(1280, 720, 640, 360, 1);
    expect(dim.width).toBeGreaterThanOrEqual(640);
    expect(dim.height).toBeGreaterThanOrEqual(360);
  });

  it('limita a densidade maxima a 2x para evitar consumo excessivo de memoria', () => {
    const dimDpr2 = dimensionarRender(640, 480, 640, 480, 2);
    const dimDpr3 = dimensionarRender(640, 480, 640, 480, 3);
    // DPR 3 deve ser clampado para DPR 2
    expect(dimDpr3.width).toBe(dimDpr2.width);
    expect(dimDpr3.height).toBe(dimDpr2.height);
  });

  it('respeita o teto maximo de resolucao de 1920 pixels', () => {
    const dim = dimensionarRender(3840, 2160, 1920, 1080, 2);
    expect(Math.max(dim.width, dim.height)).toBeLessThanOrEqual(1920);
  });
});
