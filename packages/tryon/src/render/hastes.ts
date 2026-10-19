/**
 * @provotica/tryon - render/hastes.ts
 *
 * Ajuste e divisao de hastes de armacoes 3D.
 * Alinha as hastes da dobradica ate o ponto de descanso na orelha,
 * permitindo articulacao individual nos pivos laterais.
 * Regras: sem travessao e sem emoji.
 */

import * as THREE from 'three';
import { templePoint } from './layout';

const TEMPLE_START = 0.2;
const TEMPLE_SPLAY_MM = 9;
const TEMPLE_PAST_EAR_MM = 15;
const BINS = 24;

export interface EarFit {
  /** mm por unidade do modelo na largura e altura */
  k: number;
  /** mm por unidade do modelo na profundidade */
  kz: number;
  /** Centro vertical do modelo em unidades originais */
  centerY: number;
  /** z maximo do modelo (plano frontal) */
  maxZ: number;
  /** Posicao Z da frente no espaco da armacao em mm */
  frontPlaneZ: number;
  /** Altura de descanso na orelha em mm */
  earY: number;
  /** Profundidade de descanso na orelha em mm (negativa) */
  earZ: number;
}

export interface TempleFitInfo {
  zStart: number;
  hingeY: number;
  sides: Record<-1 | 1, { hingeX: number; earX: number }>;
}

/**
 * Ajusta as hastes de qualquer modelo 3D para irem da dobradica ate a orelha.
 */
export function fitTemplesToEar(scene: THREE.Object3D, fit: EarFit): TempleFitInfo | null {
  scene.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(scene.matrixWorld).invert();
  const box = new THREE.Box3().setFromObject(scene);
  const zRange = box.max.z - box.min.z;
  if (!(zRange > 0) || !(fit.k > 0) || !(fit.kz > 0)) return null;

  type Item = { mesh: THREE.Mesh; pos: THREE.BufferAttribute; m: THREE.Matrix4; mInv: THREE.Matrix4 };
  const items: Item[] = [];
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    const pos = mesh.isMesh ? (mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined) : undefined;
    if (!pos) return;
    const m = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
    items.push({ mesh, pos, m, mInv: new THREE.Matrix4().copy(m).invert() });
  });

  const zStart = box.max.z - TEMPLE_START * zRange;
  const zEar = fit.maxZ + (fit.earZ - fit.frontPlaneZ) / fit.kz;
  const yEar = fit.centerY + fit.earY / fit.k;
  if (!(zEar < zStart)) return null;

  const zNeed = zEar - TEMPLE_PAST_EAR_MM / fit.kz;
  const stretch = box.min.z > zNeed ? (zStart - zNeed) / (zStart - box.min.z) : 1;
  const zEnd = Math.min(box.min.z, zNeed);

  const v = new THREE.Vector3();
  const bins: number[][] = Array.from({ length: BINS }, () => []);
  const binOf = (z: number) => Math.min(BINS - 1, Math.max(0, Math.floor(((zStart - z) / (zStart - zEnd)) * BINS)));

  for (const it of items) {
    for (let i = 0; i < it.pos.count; i++) {
      v.fromBufferAttribute(it.pos, i).applyMatrix4(it.m);
      if (v.z >= zStart) continue;
      const z = zStart - (zStart - v.z) * stretch;
      bins[binOf(z)].push(v.y);
    }
  }

  const med = bins.map((a) => {
    if (!a.length) return NaN;
    a.sort((x, y) => x - y);
    return (a[Math.floor(a.length * 0.1)] + a[Math.min(a.length - 1, Math.floor(a.length * 0.9))]) / 2;
  });

  if (med.filter((x) => !Number.isNaN(x)).length < BINS / 3) return null;

  for (let i = 0; i < BINS; i++) {
    if (Number.isNaN(med[i])) med[i] = i > 0 ? med[i - 1] : (med.find((x) => !Number.isNaN(x)) as number);
  }

  const sm = med.map((_, i) => (med[Math.max(0, i - 1)] + med[i] + med[Math.min(BINS - 1, i + 1)]) / 3);

  const center = (z: number) => {
    const f = ((zStart - z) / (zStart - zEnd)) * BINS - 0.5;
    const i = Math.max(0, Math.min(BINS - 1, Math.floor(f)));
    const j = Math.min(BINS - 1, i + 1);
    const w = Math.max(0, Math.min(1, f - i));
    return sm[i] * (1 - w) + sm[j] * w;
  };

  const yHinge = center(zStart);
  const ease = (t: number) => t * t * (3 - 2 * t);
  const binW = (zStart - zEnd) / BINS;
  const xs: Record<string, number[]> = { h0: [], h1: [], e0: [], e1: [] };
  let changed = false;

  for (const it of items) {
    const geo = it.mesh.geometry.clone();
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(it.m);
      if (v.z >= zStart) continue;
      const z = zStart - (zStart - v.z) * stretch;
      const u = (zStart - z) / (zStart - zEar);
      const line = yHinge + (yEar - yHinge) * u;
      v.y = v.y - center(z) + line;
      v.z = z;
      v.x += Math.sign(v.x) * (TEMPLE_SPLAY_MM / fit.k) * ease(Math.min(1, u));
      const sideKey = v.x < 0 ? '0' : '1';
      if (zStart - z < binW) xs['h' + sideKey].push(v.x);
      if (Math.abs(z - zEar) < binW) xs['e' + sideKey].push(v.x);
      v.applyMatrix4(it.mInv);
      pos.setXYZ(i, v.x, v.y, v.z);
      changed = true;
    }
    pos.needsUpdate = true;
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    it.mesh.geometry.dispose();
    it.mesh.geometry = geo;
  }

  if (!changed) return null;

  const median = (a: number[], fb: number) => {
    if (!a.length) return fb;
    a.sort((x, y) => x - y);
    return a[Math.floor(a.length / 2)];
  };

  const hl = median(xs.h0, box.min.x);
  const hr = median(xs.h1, box.max.x);

  return {
    zStart,
    hingeY: yHinge,
    sides: {
      [-1]: { hingeX: hl, earX: median(xs.e0, hl) },
      [1]: { hingeX: hr, earX: median(xs.e1, hr) },
    } as Record<-1 | 1, { hingeX: number; earX: number }>,
  };
}

/**
 * Separa as hastes do restante da armacao em grupos com pivo na dobradica.
 */
export function splitTemplesAtHinges(
  scene: THREE.Object3D,
  info: TempleFitInfo
): { side: -1 | 1; pivot: THREE.Group }[] {
  scene.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(scene.matrixWorld).invert();
  const meshes: THREE.Mesh[] = [];
  scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
  });

  const pivots: Record<string, THREE.Group> = {};
  const pivotOf = (side: -1 | 1) => {
    const key = String(side);
    if (!pivots[key]) {
      const g = new THREE.Group();
      g.position.set(info.sides[side].hingeX, info.hingeY, info.zStart);
      pivots[key] = g;
    }
    return pivots[key];
  };

  const isLens = (m: THREE.Mesh) => {
    const mat = m.material as THREE.Material;
    return m.name === 'lens' || m.parent?.name === 'lens' || mat?.name === 'lens' || /lente/i.test(m.name);
  };

  for (const mesh of meshes) {
    if (isLens(mesh)) continue;
    const m = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
    mesh.geometry.applyMatrix4(m);
    mesh.removeFromParent();
    mesh.position.set(0, 0, 0);
    mesh.quaternion.identity();
    mesh.scale.set(1, 1, 1);
    scene.add(mesh);

    const geo = mesh.geometry;
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const index = geo.getIndex();
    const n = index ? index.count : pos.count;
    const at = (i: number) => (index ? index.getX(i) : i);
    const rest: number[] = [];
    const parts: Record<string, number[]> = { '-1': [], '1': [] };

    for (let t = 0; t + 2 < n; t += 3) {
      const a = at(t), b = at(t + 1), c = at(t + 2);
      const behind = pos.getZ(a) < info.zStart && pos.getZ(b) < info.zStart && pos.getZ(c) < info.zStart;
      const sx = Math.sign(pos.getX(a) + pos.getX(b) + pos.getX(c));
      if (behind && sx !== 0) parts[String(sx)].push(a, b, c);
      else rest.push(a, b, c);
    }

    if (!parts['-1'].length && !parts['1'].length) continue;
    geo.setIndex(rest);

    for (const side of [-1, 1] as const) {
      const idx = parts[String(side)];
      if (!idx.length) continue;
      const g = new THREE.BufferGeometry();
      for (const name of Object.keys(geo.attributes)) g.setAttribute(name, geo.getAttribute(name));
      g.setIndex(idx);
      g.computeBoundingBox();
      g.computeBoundingSphere();
      const part = new THREE.Mesh(g, mesh.material);
      part.name = mesh.name;
      part.userData.templeSide = side;
      const pivot = pivotOf(side);
      part.position.copy(pivot.position).multiplyScalar(-1);
      pivot.add(part);
    }
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
  }

  return (Object.keys(pivots) as ('-1' | '1')[]).map((key) => {
    scene.add(pivots[key]);
    return { side: (key === '1' ? 1 : -1) as -1 | 1, pivot: pivots[key] };
  });
}

/**
 * Cria geometria procedural de faixa de haste para armacoes com imagem ou simplificadas.
 */
export function criarGeometriaHaste(
  side: -1 | 1,
  lengthMm: number,
  heightMm: number,
  yOffsetMm = 0,
  dropMm = 0,
  earDepthMm = lengthMm
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const steps = 24;
  const endMm = Math.min(lengthMm, earDepthMm + 2);
  const fadeMm = 8;

  for (let i = 0; i <= steps; i++) {
    const d = (i / steps) * endMm;
    const t = d / lengthMm;
    const p = templePoint(t, side, lengthMm, dropMm, earDepthMm);
    positions.push(p.x, p.y + yOffsetMm - heightMm / 2, p.z, p.x, p.y + yOffsetMm + heightMm / 2, p.z);
    uvs.push(t, 0, t, 1);
    const a = Math.max(0, Math.min(1, (endMm - d) / fadeMm));
    colors.push(1, 1, 1, a, 1, 1, 1, a);
    if (i < steps) {
      const k = i * 2;
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
