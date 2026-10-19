import { describe, it, expect } from 'vitest';
import {
  extrairAncoras,
  rostoCortado,
  calcularAreaRosto,
  selecionarMaiorRosto,
  obterCoord,
} from '../../src/motor/ancoras';

describe('Extracao de ancoras faciais (packages/tryon/src/motor/ancoras.ts)', () => {
  const criarPontos = () => {
    const pontos = new Float32Array(478 * 3);
    for (let i = 0; i < 478; i++) {
      pontos[i * 3] = 0.5;
      pontos[i * 3 + 1] = 0.5;
      pontos[i * 3 + 2] = 0.0;
    }
    const setPt = (idx: number, x: number, y: number) => {
      pontos[idx * 3] = x;
      pontos[idx * 3 + 1] = y;
      pontos[idx * 3 + 2] = 0;
    };

    setPt(33, 0.35, 0.45);
    setPt(133, 0.45, 0.45);
    setPt(362, 0.55, 0.45);
    setPt(263, 0.65, 0.45);
    setPt(168, 0.50, 0.50);
    setPt(234, 0.28, 0.50);
    setPt(454, 0.72, 0.50);

    return pontos;
  };

  it('extrai ancoras faciais em pixels a partir de Float32Array', () => {
    const pontos = criarPontos();
    const ancoras = extrairAncoras(pontos, 640, 480, false);

    expect(ancoras).not.toBeNull();
    if (!ancoras) return;

    // Centro do olho direito: medio entre 0.35 e 0.45 = 0.40 * 640 = 256 px
    expect(ancoras.olhoEsquerdo.x).toBeCloseTo(256, 1);
    expect(ancoras.olhoEsquerdo.y).toBeCloseTo(0.45 * 480, 1);

    // Centro do olho esquerdo: medio entre 0.55 e 0.65 = 0.60 * 640 = 384 px
    expect(ancoras.olhoDireito.x).toBeCloseTo(384, 1);
    expect(ancoras.olhoDireito.y).toBeCloseTo(0.45 * 480, 1);

    // Distancia interocular: 384 - 256 = 128 px
    expect(ancoras.distanciaOlhosPx).toBeCloseTo(128, 1);

    // Ponte do nariz: 0.50 * 640 = 320 px, 0.50 * 480 = 240 px
    expect(ancoras.ponteNariz.x).toBeCloseTo(320, 1);
    expect(ancoras.ponteNariz.y).toBeCloseTo(240, 1);

    // Largura facial entre 234 e 454: (0.72 - 0.28) * 640 = 281.6 px
    expect(ancoras.larguraRostoPx).toBeCloseTo(281.6, 1);
    expect(ancoras.inclinacaoRad).toBeCloseTo(0, 4);
  });

  it('inverte mapeamento anatomico sob espelhamento de selfie sem mudar coordenadas', () => {
    const pontos = criarPontos();
    const naoEspelhado = extrairAncoras(pontos, 640, 480, false);
    const espelhado = extrairAncoras(pontos, 640, 480, true);

    expect(naoEspelhado).not.toBeNull();
    expect(espelhado).not.toBeNull();

    expect(espelhado?.olhoEsquerdo.x).toBe(naoEspelhado?.olhoDireito.x);
    expect(espelhado?.olhoDireito.x).toBe(naoEspelhado?.olhoEsquerdo.x);
  });

  it('detecta rosto cortado nas bordas da imagem', () => {
    const pontos = criarPontos();
    expect(rostoCortado(pontos, 0.01)).toBe(false);

    // Forca ponte do nariz na borda (< 0.01)
    pontos[168 * 3] = 0.005;
    expect(rostoCortado(pontos, 0.01)).toBe(true);
  });

  it('seleciona o maior rosto entre multiplas deteccoes', () => {
    const r1 = criarPontos(); // Area normal
    const r2 = new Float32Array(478 * 3); // Rosto menor ao fundo
    for (let i = 0; i < 478; i++) {
      r2[i * 3] = 0.8 + (r1[i * 3] - 0.5) * 0.2;
      r2[i * 3 + 1] = 0.8 + (r1[i * 3 + 1] - 0.5) * 0.2;
    }

    const maior = selecionarMaiorRosto([r2, r1]);
    expect(maior).toBe(r1);
  });
});
