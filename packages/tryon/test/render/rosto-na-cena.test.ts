/**
 * @provotica/tryon - test/render/rosto-na-cena.test.ts
 *
 * Cada ponto do rosto tem que cair em cima do mesmo ponto do video de fundo,
 * com e sem espelhamento. Se a malha do oclusor sair do lugar, a haste aparece
 * por cima da bochecha ao girar a cabeca.
 * Regras: sem travessao e sem emoji.
 */

import { describe, expect, it } from 'vitest';
import { cabecaNaCena, pontoNaCena, rostoRelativoNaCena, type VistaCena } from '../../src/render/rosto-na-cena';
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

describe('cabecaNaCena', () => {
  const vista: VistaCena = { largura: 400, altura: 700, gw: 1000, gh: 700, espelhado: true };

  function rostoComLargura(largura: number, yaw: number): Float32Array {
    // Pontos 234 e 454 a meia largura de cada lado, girados em torno da ponte.
    const p = new Float32Array(478 * 3);
    p[BRIDGE_INDEX * 3] = 0.5;
    p[BRIDGE_INDEX * 3 + 1] = 0.4;
    for (const [i, lado] of [[234, -1], [454, 1]] as const) {
      const x = (lado * largura) / 2;
      const z = 0.06; // atras da ponte
      p[i * 3] = 0.5 + (x * Math.cos(yaw) + z * Math.sin(yaw));
      p[i * 3 + 1] = 0.45;
      p[i * 3 + 2] = -x * Math.sin(yaw) + z * Math.cos(yaw);
    }
    return p;
  }

  it('usa a largura real do rosto para a largura da cabeca', () => {
    const estreito = cabecaNaCena(5, rostoRelativoNaCena(rostoComLargura(0.12, 0), vista));
    const largo = cabecaNaCena(5, rostoRelativoNaCena(rostoComLargura(0.16, 0), vista));
    expect(largo.radiusX).toBeGreaterThan(estreito.radiusX);
    expect(estreito.radiusX).toBeCloseTo(0.12 * 1000 * 0.52, 0);
  });

  it('a largura nao encolhe quando a cabeca gira', () => {
    const frente = cabecaNaCena(5, rostoRelativoNaCena(rostoComLargura(0.14, 0), vista));
    const girado = cabecaNaCena(5, rostoRelativoNaCena(rostoComLargura(0.14, 0.5), vista));
    expect(girado.radiusX).toBeCloseTo(frente.radiusX, 1);
  });

  it('sem malha do rosto usa a distancia entre os olhos', () => {
    const c = cabecaNaCena(5, null);
    expect(c.radiusX).toBeCloseTo(5 * 63 * 1.144, 3);
  });

  it('nao depende do tamanho escolhido da armacao', () => {
    // A unica entrada de escala e o px/mm do rosto; o tamanho da armacao nao entra.
    expect(cabecaNaCena.length).toBe(2);
  });
});
