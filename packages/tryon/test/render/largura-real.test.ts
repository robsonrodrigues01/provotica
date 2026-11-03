/**
 * @provotica/tryon - test/render/largura-real.test.ts
 *
 * Cada armacao aparece com a largura do proprio cadastro, nao com 140 mm para todas.
 * Regras: sem travessao e sem emoji.
 */

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { normalizarModeloGlb } from '../../src/render/glb';

function armacao(): THREE.Group {
  const g = new THREE.Group();
  const frente = new THREE.Mesh(new THREE.BoxGeometry(100, 35, 4));
  frente.name = 'frente';
  g.add(frente);
  for (const x of [-48, 48]) {
    for (let i = 0; i < 30; i++) {
      const t = i / 29;
      const m = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 3));
      m.name = x < 0 ? 'haste_esquerda_externa' : 'haste_direita_externa';
      m.position.set(x, 10 + 10 * t, -5 - t * 95);
      g.add(m);
    }
  }
  return g;
}

function larguraDoModelo(larguraMm: number): number {
  const m = normalizarModeloGlb(armacao(), { frontWidthMm: larguraMm });
  m.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(m.root);
  return box.max.x - box.min.x;
}

describe('largura real da armacao', () => {
  it('uma armacao menor sai menor e uma maior sai maior', () => {
    const pequena = larguraDoModelo(124);
    const padrao = larguraDoModelo(140);
    const grande = larguraDoModelo(152);
    expect(pequena).toBeLessThan(padrao);
    expect(grande).toBeGreaterThan(padrao);
    expect(grande / pequena).toBeCloseTo(152 / 124, 1);
  });

  it('o modelo informa a largura pedida', () => {
    expect(normalizarModeloGlb(armacao(), { frontWidthMm: 128 }).larguraMm).toBe(128);
  });
});
