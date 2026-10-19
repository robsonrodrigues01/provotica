/**
 * @provotica/tryon - test/render/hastes.test.ts
 *
 * Testes unitarios de ajuste e articulacao de hastes da armacao.
 * Regras: sem travessao e sem emoji.
 */

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { criarGeometriaHaste, fitTemplesToEar, splitTemplesAtHinges } from '../../src/render/hastes';

describe('hastes e dobradicas', () => {
  it('criarGeometriaHaste gera BufferGeometry com atributos obrigatorios', () => {
    const geo = criarGeometriaHaste(1, 145, 15, 0, 0, 145);
    expect(geo.getAttribute('position')).toBeDefined();
    expect(geo.getAttribute('uv')).toBeDefined();
    expect(geo.getAttribute('color')).toBeDefined();
    expect(geo.getIndex()).toBeDefined();

    const count = geo.getAttribute('position').count;
    expect(count).toBeGreaterThan(40);
  });

  it('fitTemplesToEar alinha a haste a orelha sem alterar a frente da armacao', () => {
    const group = new THREE.Group();
    const frontGeo = new THREE.BoxGeometry(140, 40, 6);
    frontGeo.translate(0, 0, -3);
    const frontMesh = new THREE.Mesh(frontGeo);
    frontMesh.name = 'frente';
    group.add(frontMesh);

    // Hastes sinteticas nas duas pontas
    for (const x of [-68, 68]) {
      for (let i = 0; i < 40; i++) {
        const t = i / 39;
        const m = new THREE.Mesh(new THREE.BoxGeometry(3, 5, 4));
        m.position.set(x, 12 + 18 * t, -8 - t * 137);
        group.add(m);
      }
    }

    const frontBoxAntes = new THREE.Box3().setFromObject(frontMesh);

    const fit = {
      k: 1,
      kz: 1,
      centerY: 0,
      maxZ: 0,
      frontPlaneZ: 8,
      earY: -2,
      earZ: -105,
    };

    const info = fitTemplesToEar(group, fit);
    expect(info).not.toBeNull();
    expect(info!.zStart).toBeDefined();
    expect(info!.sides[-1]).toBeDefined();
    expect(info!.sides[1]).toBeDefined();

    // A frente nao deve ter sido alterada
    const frontBoxDepois = new THREE.Box3().setFromObject(frontMesh);
    expect(frontBoxDepois.min.y).toBeCloseTo(frontBoxAntes.min.y);

    // Divisao das hastes nas dobradicas
    const pivots = splitTemplesAtHinges(group, info!);
    expect(pivots.length).toBe(2);
    const lados = pivots.map((p) => p.side).sort();
    expect(lados).toEqual([-1, 1]);
  });
});
