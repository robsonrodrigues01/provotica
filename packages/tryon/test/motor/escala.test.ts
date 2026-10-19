import { describe, it, expect } from 'vitest';
import {
  escalaInicial,
  mmParaPx,
  pxParaMm,
  escalaProporcionalRosto,
  calcularEscalaComTamanho,
  DP_PADRAO_MM,
  LARGURA_ARMACAO_PADRAO_MM,
} from '../../src/motor/escala';
import { TAMANHO_INICIAL_PERCENT } from '../../src/motor/tamanho';

describe('Calculos de escala (packages/tryon/src/motor/escala.ts)', () => {
  it('calcula escalaInicial para valores nominais (63 px a 63 mm)', () => {
    const res = escalaInicial(63, 140, 63, 0);
    expect(res.pxPorMm).toBeCloseTo(1.0, 5);
    expect(res.larguraPx).toBeCloseTo(140.0, 5);
  });

  it('compensa reducao aparente da distancia interocular sob guinada (yaw)', () => {
    // Sob rotacao de 60 graus (pi/3), cos(60) = 0.5 => fator de correcao = 2.0
    const res = escalaInicial(63, 140, 63, Math.PI / 3);
    expect(res.pxPorMm).toBeCloseTo(2.0, 4);
    expect(res.larguraPx).toBeCloseTo(280.0, 4);
  });

  it('retorna escala nula para entradas invalidas', () => {
    expect(escalaInicial(0).pxPorMm).toBe(0);
    expect(escalaInicial(-50).pxPorMm).toBe(0);
    expect(escalaInicial(NaN).pxPorMm).toBe(0);
  });

  it('converte corretamente entre mm e px (mmParaPx e pxParaMm)', () => {
    const pxPorMm = 2.5;
    const mmOriginal = 138;
    const px = mmParaPx(mmOriginal, pxPorMm);
    expect(px).toBe(345);

    const mmRecalculado = pxParaMm(px, pxPorMm);
    expect(mmRecalculado).toBeCloseTo(mmOriginal, 6);
  });

  it('calcula escala proporcional ao contorno do rosto', () => {
    // Proporcao tipica rosto/olhos = 2.2
    const escala = escalaProporcionalRosto(2.2, 140);
    expect(escala).toBeGreaterThan(0.55);
    expect(escala).toBeLessThan(1.1);

    // Fallback seguro para rosto nao medido
    expect(escalaProporcionalRosto(null)).toBe(0.8);
  });

  it('aplica 115 por cento do tamanho inicial padrao sobre a escala base', () => {
    const escalaBase = 1.0;
    const escalaComTamanho = calcularEscalaComTamanho(escalaBase, TAMANHO_INICIAL_PERCENT);
    expect(escalaComTamanho).toBeCloseTo(1.15, 6);

    const escalaCustom = calcularEscalaComTamanho(2.0, 115);
    expect(escalaCustom).toBeCloseTo(2.30, 6);
  });
});
