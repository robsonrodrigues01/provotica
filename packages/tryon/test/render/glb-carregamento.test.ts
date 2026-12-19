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

  it('preserva o recorte por alfa (MASK) e nao inventa um onde nao havia', () => {
    const group = new THREE.Group();
    const comMascara = new THREE.Mesh(new THREE.BoxGeometry(100, 35, 4), new THREE.MeshStandardMaterial({ alphaTest: 0.5 }));
    const semMascara = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 4), new THREE.MeshStandardMaterial());
    group.add(comMascara, semMascara);

    normalizarModeloGlb(group);

    expect((comMascara.material as THREE.MeshStandardMaterial).alphaTest).toBe(0.5);
    expect((semMascara.material as THREE.MeshStandardMaterial).alphaTest).toBe(0);
  });

  it('preserva textura e opacidade da lente solar quando o GLB traz mapa RGBA (BLEND)', () => {
    const group = new THREE.Group();
    const frente = new THREE.Mesh(new THREE.BoxGeometry(100, 35, 4));
    frente.name = 'frente';
    const tex = new THREE.DataTexture(new Uint8Array([90, 50, 30, 220]), 1, 1);
    const lenteComMapa = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 25),
      new THREE.MeshStandardMaterial({
        name: 'lente',
        map: tex,
        transparent: true,
        opacity: 1,
        color: 0xffffff,
      })
    );
    lenteComMapa.name = 'lente 0';
    const lenteSemMapa = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 25),
      new THREE.MeshStandardMaterial({ name: 'lens', opacity: 1 })
    );
    lenteSemMapa.name = 'lens';
    group.add(frente, lenteComMapa, lenteSemMapa);

    const res = normalizarModeloGlb(group);

    const matComMapa = lenteComMapa.material as THREE.MeshPhysicalMaterial;
    expect(matComMapa.map).toBe(tex);
    expect(matComMapa.opacity).toBe(1);
    expect(matComMapa.transparent).toBe(true);
    expect(res.texturas).toContain(tex);

    const matSemMapa = lenteSemMapa.material as THREE.MeshPhysicalMaterial;
    expect(matSemMapa.map).toBeNull();
    expect(matSemMapa.opacity).toBe(0.15);
  });

  it('nao duplica hastes ja separadas geometricamente com lado invertido em modelTemples', () => {
    const group = new THREE.Group();
    const frente = new THREE.Mesh(new THREE.BoxGeometry(140, 40, 4));
    frente.name = 'frente';
    group.add(frente);

    // Convencao do motor 3D: haste_esquerda fica em +X e haste_direita fica em -X
    const hasteEsq = new THREE.Mesh(new THREE.BoxGeometry(3, 5, 130, 1, 1, 20));
    hasteEsq.name = 'haste_esquerda';
    hasteEsq.position.set(68, 5, -70);
    const hasteDir = new THREE.Mesh(new THREE.BoxGeometry(3, 5, 130, 1, 1, 20));
    hasteDir.name = 'haste_direita';
    hasteDir.position.set(-68, 5, -70);
    group.add(hasteEsq, hasteDir);

    const res = normalizarModeloGlb(group, { frontWidthMm: 140 });

    const ladoEsq = res.sideTemples.find((t) => t.mesh.name === 'haste_esquerda');
    const ladoDir = res.sideTemples.find((t) => t.mesh.name === 'haste_direita');
    expect(ladoEsq?.side).toBe(1);
    expect(ladoDir?.side).toBe(-1);
    // Nenhuma malha de sideTemples deve entrar tambem em modelTemples (evita ocultar a haste visivel)
    for (const s of res.sideTemples) {
      expect(res.modelTemples.some((m) => m.mesh === s.mesh)).toBe(false);
    }
    // Se sobrou pedaco da dobradica em modelTemples, o lado bate com o X real
    for (const m of res.modelTemples) {
      if (m.mesh.name === 'haste_esquerda') expect(m.side).toBe(1);
      if (m.mesh.name === 'haste_direita') expect(m.side).toBe(-1);
    }
  });
});
