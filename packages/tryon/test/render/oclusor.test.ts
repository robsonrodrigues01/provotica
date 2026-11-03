/**
 * @provotica/tryon - test/render/oclusor.test.ts
 *
 * Testes unitarios do oclusor de cabeca e malha facial.
 * Regras: sem travessao e sem emoji.
 */

import { describe, expect, it } from 'vitest';
import {
  criarOclusorCabeca,
  criarOclusorRosto,
  faceTriangles,
  posicionarOclusorRosto,
  BRIDGE_INDEX,
  FACE_OCCLUDER_BACK_MM,
} from '../../src/render/oclusor';

describe('oclusores faciais', () => {
  it('faceTriangles retorna a lista de indices de triangulos do MediaPipe', () => {
    const triangulos = faceTriangles();
    expect(triangulos.length).toBe(852 * 3);
  });

  it('posicionarOclusorRosto translada vertices somando ancoragem e recuo nasal', () => {
    const pos = new Float32Array(3);
    const rel = new Float32Array([10, -20, -5]);
    const anchor = { x: 320, y: -240, z: 0 };
    const backPx = 15;

    posicionarOclusorRosto(pos, rel, anchor, backPx);

    expect(pos[0]).toBeCloseTo(330);
    expect(pos[1]).toBeCloseTo(-260);
    expect(pos[2]).toBeCloseTo(-20);
  });

  it('criarOclusorCabeca configura malha apenas para escrita de profundidade', () => {
    const { mesh, material } = criarOclusorCabeca();
    expect(mesh.renderOrder).toBe(0);
    expect(material.depthWrite).toBe(true);
    expect(material.colorWrite).toBe(false);
  });

  it('criarOclusorRosto cria geometria com vertices e indices corretos', () => {
    const { mesh, material } = criarOclusorRosto();
    expect(mesh.renderOrder).toBe(0);
    expect(material.depthWrite).toBe(true);
    expect(material.colorWrite).toBe(false);
    expect(mesh.geometry.attributes.position.count).toBe(478);
  });
});
