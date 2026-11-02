import { describe, expect, it } from 'vitest';
import {
  AJUSTE_NEUTRO,
  FATOR_MAX,
  FATOR_MIN,
  LUZ_AMBIENTE_BASE,
  LUZ_CHAVE_BASE,
  TOM_MAX,
  TOM_MIN,
  ajusteDeLuz,
  medirLuz,
  suavizarLuz,
} from '../../src/render/luz-ambiente';

function quadro(r: number, g: number, b: number, pixels = 4): Uint8ClampedArray {
  const out = new Uint8ClampedArray(pixels * 4);
  for (let i = 0; i < pixels; i++) out.set([r, g, b, 255], i * 4);
  return out;
}

describe('medirLuz', () => {
  it('devolve null sem pixels', () => {
    expect(medirLuz(new Uint8ClampedArray(0))).toBeNull();
  });

  it('mede preto e branco', () => {
    expect(medirLuz(quadro(0, 0, 0))!.luminancia).toBe(0);
    expect(medirLuz(quadro(255, 255, 255))!.luminancia).toBeCloseTo(1, 5);
  });

  it('pondera o verde mais que o azul', () => {
    const verde = medirLuz(quadro(0, 255, 0))!.luminancia;
    const azul = medirLuz(quadro(0, 0, 255))!.luminancia;
    expect(verde).toBeGreaterThan(azul);
  });
});

describe('ajusteDeLuz', () => {
  it('em luz de referencia mantem as intensidades base', () => {
    const a = ajusteDeLuz({ luminancia: 0.45, r: 0.45, g: 0.45, b: 0.45 });
    expect(a.ambiente).toBeCloseTo(LUZ_AMBIENTE_BASE, 2);
    expect(a.chave).toBeCloseTo(LUZ_CHAVE_BASE, 2);
    expect(a.cor).toEqual([1, 1, 1]);
  });

  it('escurece em ambiente escuro, com limite', () => {
    const a = ajusteDeLuz({ luminancia: 0, r: 0, g: 0, b: 0 });
    expect(a.ambiente).toBeCloseTo(LUZ_AMBIENTE_BASE * FATOR_MIN, 5);
    expect(a.cor).toEqual([1, 1, 1]);
  });

  it('clareia em ambiente muito claro, com limite', () => {
    const a = ajusteDeLuz({ luminancia: 1, r: 1, g: 1, b: 1 });
    expect(a.chave).toBeCloseTo(LUZ_CHAVE_BASE * FATOR_MAX, 5);
  });

  it('puxa a cor para o tom quente do ambiente sem exagerar', () => {
    const a = ajusteDeLuz({ luminancia: 0.5, r: 0.9, g: 0.5, b: 0.1 });
    expect(a.cor[0]).toBeGreaterThan(1);
    expect(a.cor[2]).toBeLessThan(1);
    for (const c of a.cor) {
      expect(c).toBeGreaterThanOrEqual(TOM_MIN);
      expect(c).toBeLessThanOrEqual(TOM_MAX);
    }
  });

  it('o ajuste neutro bate com os valores base', () => {
    expect(AJUSTE_NEUTRO.ambiente).toBe(LUZ_AMBIENTE_BASE);
    expect(AJUSTE_NEUTRO.chave).toBe(LUZ_CHAVE_BASE);
  });
});

describe('suavizarLuz', () => {
  const escuro = { luminancia: 0.1, r: 0.1, g: 0.1, b: 0.1 };
  const claro = { luminancia: 0.9, r: 0.9, g: 0.9, b: 0.9 };

  it('a primeira leitura vale como esta', () => {
    expect(suavizarLuz(null, claro)).toEqual(claro);
  });

  it('anda so uma fracao em direcao a nova leitura', () => {
    const r = suavizarLuz(escuro, claro, 0.25);
    expect(r.luminancia).toBeCloseTo(0.3, 5);
  });
});
