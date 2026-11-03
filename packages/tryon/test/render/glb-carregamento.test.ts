/**
 * @provotica/tryon - test/render/glb-carregamento.test.ts
 *
 * Teste do carregamento e normalizacao do modelo 3D real de oculos (GLB).
 * Regras: sem travessao e sem emoji.
 */

import { describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as THREE from 'three';
import { normalizarModeloGlb } from '../../src/render/glb';

// O GLB real fica fora do git, no computador de quem gera os modelos; em outras maquinas (CI) o
// teste e pulado. PROVOTICA_GLB_REAL aponta para outro arquivo.
const CAMINHO_GLB_REAL =
  process.env.PROVOTICA_GLB_REAL ??
  '/Users/robsoncoffy/Library/Mobile Documents/com~apple~CloudDocs/Provótica/Modelos/ray-ban 1/armacao_bruto.glb';

describe('carregamento e normalizacao de modelo GLB', () => {
  it.skipIf(!fs.existsSync(CAMINHO_GLB_REAL))('o arquivo GLB real da armacao existe e tem tamanho esperado (> 2 MB)', () => {
    expect(fs.existsSync(CAMINHO_GLB_REAL)).toBe(true);
    const stats = fs.statSync(CAMINHO_GLB_REAL);
    expect(stats.size).toBeGreaterThan(2 * 1024 * 1024);
  });

  it('normalizarModeloGlb centraliza a armacao, ajusta largura em mm e separa hastes e lentes', () => {
    // Monta cena representativa com a mesma estrutura dos nos do GLB real
    const group = new THREE.Group();

    const frente = new THREE.Mesh(new THREE.BoxGeometry(100, 35, 4));
    frente.name = 'frente';
    group.add(frente);

    const lenteDir = new THREE.Mesh(new THREE.PlaneGeometry(30, 25));
    lenteDir.name = 'lente_direita';
    group.add(lenteDir);

    const lenteEsq = new THREE.Mesh(new THREE.PlaneGeometry(30, 25));
    lenteEsq.name = 'lente_esquerda';
    group.add(lenteEsq);

    // Hastes esquerda e direita
    for (const x of [-48, 48]) {
      for (let i = 0; i < 30; i++) {
        const t = i / 29;
        const m = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 3));
        m.name = x < 0 ? 'haste_esquerda_externa' : 'haste_direita_externa';
        m.position.set(x, 10 + 10 * t, -5 - t * 95);
        group.add(m);
      }
    }

    const normalizado = normalizarModeloGlb(group, { frontWidthMm: 140 });

    expect(normalizado.larguraMm).toBe(140);
    expect(normalizado.root).toBeDefined();

    // Dimensoes da caixa normalizada devem estar no padrao plausivel (120 a 160 mm)
    const box = new THREE.Box3().setFromObject(normalizado.root);
    const largura = box.max.x - box.min.x;
    expect(largura).toBeGreaterThanOrEqual(120);
    expect(largura).toBeLessThanOrEqual(160);


    // Materiais de lentes devem ser fisicos translúcidos
    let encontrouLente = false;
    normalizado.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && /lente/.test(mesh.name)) {
        encontrouLente = true;
        expect((mesh.material as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial).toBe(true);
        expect((mesh.material as THREE.MeshPhysicalMaterial).transparent).toBe(true);
        expect((mesh.material as THREE.MeshPhysicalMaterial).depthWrite).toBe(false);
      }
    });
    expect(encontrouLente).toBe(true);

    // Medidas das hastes vistas de cima, em mm da armacao
    for (const side of [-1, 1] as const) {
      const h = normalizado.hastesMm[side]!;
      expect(h.hingeX).toBeGreaterThan(55);
      expect(h.hingeX).toBeLessThan(80);
      expect(h.earX).toBeGreaterThan(h.hingeX);
      expect(h.earZ).toBeLessThan(h.hingeZ);
    }

    // Girar o pivo por -lado * angulo abre a haste para fora
    for (const { side, pivot } of normalizado.pivots) {
      const pontaX = () => {
        normalizado.root.updateMatrixWorld(true);
        const b = new THREE.Box3();
        pivot.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) b.expandByObject(o);
        });
        return side === 1 ? b.max.x : -b.min.x;
      };
      const antes = pontaX();
      pivot.rotation.y = -side * 0.2;
      expect(pontaX()).toBeGreaterThan(antes);
      pivot.rotation.y = 0;
    }
  });
});
