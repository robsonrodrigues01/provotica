import { describe, expect, it } from 'vitest';
import { avaliarQuadro, diferencaEntreQuadros, luminanciaMedia, nitidez } from '../src/qualidade-foto';

const L = 32;
const quadro = (f: (x: number, y: number) => number) => {
  const g = new Uint8ClampedArray(L * L);
  for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) g[y * L + x] = f(x, y);
  return g;
};

const liso = quadro(() => 128);
const xadrez = quadro((x, y) => ((x >> 1) + (y >> 1)) % 2 === 0 ? 30 : 220);
const degrade = quadro((x) => 100 + x); // muda devagar: desfocado

describe('luminanciaMedia', () => {
  it('e a media dos pixels em cinza', () => {
    expect(luminanciaMedia(quadro(() => 0))).toBe(0);
    expect(luminanciaMedia(quadro(() => 255))).toBe(255);
    expect(luminanciaMedia(liso)).toBe(128);
  });
});

describe('nitidez', () => {
  it('imagem com bordas fortes e mais nitida que uma lisa ou em degrade suave', () => {
    expect(nitidez(xadrez, L, L)).toBeGreaterThan(nitidez(degrade, L, L));
    expect(nitidez(degrade, L, L)).toBeGreaterThanOrEqual(nitidez(liso, L, L));
    expect(nitidez(liso, L, L)).toBe(0);
  });
});

describe('diferencaEntreQuadros', () => {
  it('e zero para quadros iguais e cresce com a mudanca', () => {
    expect(diferencaEntreQuadros(liso, liso)).toBe(0);
    expect(diferencaEntreQuadros(liso, quadro(() => 138))).toBe(10);
    expect(diferencaEntreQuadros(liso, quadro(() => 228))).toBeGreaterThan(diferencaEntreQuadros(liso, quadro(() => 138)));
  });
});

describe('avaliarQuadro', () => {
  it('tudo certo: luz boa, nitido e parado', () => {
    expect(avaliarQuadro({ cinza: xadrez, largura: L, altura: L, anterior: xadrez })).toEqual({
      luz: 'ok',
      nitida: true,
      estavel: true,
      tudoCerto: true,
    });
  });

  it('avisa luz escura ou clara demais', () => {
    expect(avaliarQuadro({ cinza: quadro(() => 20), largura: L, altura: L }).luz).toBe('escura');
    expect(avaliarQuadro({ cinza: quadro(() => 250), largura: L, altura: L }).luz).toBe('clara');
  });

  it('imagem borrada nao e nitida e nao fecha o conjunto', () => {
    const r = avaliarQuadro({ cinza: degrade, largura: L, altura: L, anterior: degrade });
    expect(r.nitida).toBe(false);
    expect(r.tudoCerto).toBe(false);
  });

  it('com tremor (quadro diferente do anterior) nao esta estavel', () => {
    const r = avaliarQuadro({ cinza: xadrez, largura: L, altura: L, anterior: quadro((x, y) => (xadrez[y * L + x] > 100 ? 40 : 200)) });
    expect(r.estavel).toBe(false);
    expect(r.tudoCerto).toBe(false);
  });

  it('sem quadro anterior ainda nao da para dizer que esta parado', () => {
    expect(avaliarQuadro({ cinza: xadrez, largura: L, altura: L }).estavel).toBe(false);
  });
});
