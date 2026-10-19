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
  landmarksParaPx,
  posicionarOclusorRosto,
  relativoAPonte,
  BRIDGE_INDEX,
  FACE_OCCLUDER_BACK_MM,
} from '../../src/render/oclusor';

describe('oclusores faciais', () => {
  it('faceTriangles retorna a lista de indices de triangulos do MediaPipe', () => {
    const triangulos = faceTriangles();
    expect(triangulos.length).toBe(852 * 3);
  });

  it('landmarksParaPx converte coordenadas normalizadas em pixels', () => {
    const normalizados = [
      { x: 0.25, y: 0.5, z: -0.1 },
      { x: 0.75, y: 0.25, z: 0.05 },
    ];
    const px = landmarksParaPx(normalizados, 640, 480);
    expect(px.length).toBe(6);

    expect(px[0]).toBeCloseTo(160);
    expect(px[1]).toBeCloseTo(240);
    expect(px[2]).toBeCloseTo(-64);

    expect(px[3]).toBeCloseTo(480);
    expect(px[4]).toBeCloseTo(120);
    expect(px[5]).toBeCloseTo(32);
  });

  it('relativoAPonte subtrai a ponte nasal e inverte eixos Y e Z para a cena 3D', () => {
    const facePx = new Float32Array(478 * 3);
    // Marco 168 (ponte)
    facePx[BRIDGE_INDEX * 3] = 300;
    facePx[BRIDGE_INDEX * 3 + 1] = 200;
    facePx[BRIDGE_INDEX * 3 + 2] = -50;

    // Outro marco arbitrario (ex: marco 0)
    facePx[0] = 310;
    facePx[1] = 220;
    facePx[2] = -40;

    const rel = relativoAPonte(facePx);
    expect(rel).not.toBeNull();

    // Na ponte, deslocamento relativo deve ser zero
    expect(rel![BRIDGE_INDEX * 3]).toBe(0);
    expect(rel![BRIDGE_INDEX * 3 + 1]).toBe(0);
    expect(rel![BRIDGE_INDEX * 3 + 2]).toBe(0);

    // No marco 0:
    // dx = 310 - 300 = 10
    // dy = -(220 - 200) = -20
    // dz = -(-40 - (-50)) = -10
    expect(rel![0]).toBeCloseTo(10);
    expect(rel![1]).toBeCloseTo(-20);
    expect(rel![2]).toBeCloseTo(-10);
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
