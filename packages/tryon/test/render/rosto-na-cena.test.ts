/**
 * @provotica/tryon - test/render/rosto-na-cena.test.ts
 *
 * Cada ponto do rosto tem que cair em cima do mesmo ponto do video de fundo,
 * com e sem espelhamento. Se a malha do oclusor sair do lugar, a haste aparece
 * por cima da bochecha ao girar a cabeca.
 * Regras: sem travessao e sem emoji.
 */

import { describe, expect, it } from 'vitest';
import { pontoNaCena, rostoRelativoNaCena, type VistaCena } from '../../src/render/rosto-na-cena';
import { BRIDGE_INDEX } from '../../src/render/oclusor';

/** Posicao em que o fundo (plano escalado em -gw quando espelhado) desenha a coordenada u, v. */
function pixelDoFundo(u: number, v: number, vista: VistaCena) {
  const sx = vista.espelhado ? -vista.gw : vista.gw;
  return {
    x: vista.largura / 2 + (u - 0.5) * sx,
    y: -vista.altura / 2 + (0.5 - v) * vista.gh,
  };
}

function rostoGirado(): Float32Array {
  const p = new Float32Array(478 * 3);
  p[BRIDGE_INDEX * 3] = 0.45;
  p[BRIDGE_INDEX * 3 + 1] = 0.4;
  p[BRIDGE_INDEX * 3 + 2] = -0.05;
  // Bochecha do lado que ficou de frente para a camera
  p[234 * 3] = 0.3;
  p[234 * 3 + 1] = 0.5;
  p[234 * 3 + 2] = 0.02;
  // Bochecha do lado que se afastou
  p[454 * 3] = 0.62;
  p[454 * 3 + 1] = 0.52;
  p[454 * 3 + 2] = 0.09;
  return p;
}

describe.each([true, false])('rosto na cena (espelhado = %s)', (espelhado) => {
  const vista: VistaCena = { largura: 400, altura: 700, gw: 1244, gh: 700, espelhado };

  it('a ponte do nariz cai em cima do video', () => {
    const p = pontoNaCena(0.45, 0.4, -0.05, vista);
    const fundo = pixelDoFundo(0.45, 0.4, vista);
    expect(p.x).toBeCloseTo(fundo.x, 3);
    expect(p.y).toBeCloseTo(fundo.y, 3);
  });

  it('cada bochecha da malha cai em cima da bochecha do video', () => {
    const pontos = rostoGirado();
    const rel = rostoRelativoNaCena(pontos, vista)!;
    const ancora = pontoNaCena(pontos[BRIDGE_INDEX * 3], pontos[BRIDGE_INDEX * 3 + 1], pontos[BRIDGE_INDEX * 3 + 2], vista);

    for (const i of [234, 454]) {
      const fundo = pixelDoFundo(pontos[i * 3], pontos[i * 3 + 1], vista);
      expect(ancora.x + rel[i * 3]).toBeCloseTo(fundo.x, 3);
      expect(ancora.y + rel[i * 3 + 1]).toBeCloseTo(fundo.y, 3);
    }
  });

  it('ponto mais longe da camera fica atras na cena (z menor)', () => {
    const pontos = rostoGirado();
    const rel = rostoRelativoNaCena(pontos, vista)!;
    expect(rel[454 * 3 + 2]).toBeLessThan(rel[234 * 3 + 2]);
    expect(rel[234 * 3 + 2]).toBeLessThan(0);
  });
});

describe('rostoRelativoNaCena', () => {
  it('devolve null sem a ponte do nariz', () => {
    const vista: VistaCena = { largura: 1, altura: 1, gw: 1, gh: 1, espelhado: true };
    expect(rostoRelativoNaCena(new Float32Array(30), vista)).toBeNull();
  });
});
