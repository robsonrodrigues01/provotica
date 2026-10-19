/**
 * @provotica/tryon - render/oclusor.ts
 *
 * Oclusor com elipsoide para a cabeca e malha de profundidade facial (MediaPipe).
 * Garante que hastes desaparecam corretamente atras das orelhas e bochechas.
 * Regras: sem travessao e sem emoji.
 */

import * as THREE from 'three';
import { FaceLandmarker } from '@mediapipe/tasks-vision';

export const BRIDGE_INDEX = 168;
export const FACE_OCCLUDER_BACK_MM = 10;

let indicesTriangulosEmCache: number[] | null = null;

/**
 * Obtem a lista de indices de triangulos da malha facial do MediaPipe (852 triangulos).
 */
export function faceTriangles(): number[] {
  if (indicesTriangulosEmCache) {
    return indicesTriangulosEmCache;
  }

  const out: number[] = [];
  try {
    const edges = FaceLandmarker?.FACE_LANDMARKS_TESSELATION;
    if (edges && edges.length > 0) {
      for (let i = 0; i + 2 < edges.length; i += 3) {
        out.push(edges[i].start, edges[i + 1].start, edges[i + 2].start);
      }
    }
  } catch {
    // Fallback silencioso caso a tesselacao nao esteja acessivel
  }

  indicesTriangulosEmCache = out;
  return out;
}

/**
 * Converte marcos do rosto normalizados (0..1) para pixels do viewport.
 */
export function landmarksParaPx(
  landmarks: Array<{ x: number; y: number; z?: number }> | Float32Array,
  width: number,
  height: number
): Float32Array {
  if (landmarks instanceof Float32Array) {
    const count = Math.floor(landmarks.length / 3);
    const out = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      out[i * 3] = landmarks[i * 3] * width;
      out[i * 3 + 1] = landmarks[i * 3 + 1] * height;
      out[i * 3 + 2] = (landmarks[i * 3 + 2] ?? 0) * width;
    }
    return out;
  }

  const out = new Float32Array(landmarks.length * 3);
  landmarks.forEach((lm, i) => {
    out[i * 3] = lm.x * width;
    out[i * 3 + 1] = lm.y * height;
    out[i * 3 + 2] = (lm.z ?? 0) * width;
  });
  return out;
}

/**
 * Converte os pontos em pixels (com Y para baixo) em deslocamentos no espaco
 * da cena 3D (Y para cima, Z para a camera), relativos a ponte do nariz.
 */
export function relativoAPonte(facePx: Float32Array): Float32Array | null {
  const count = Math.floor(facePx.length / 3);
  if (count <= BRIDGE_INDEX) return null;

  const bx = facePx[BRIDGE_INDEX * 3];
  const by = facePx[BRIDGE_INDEX * 3 + 1];
  const bz = facePx[BRIDGE_INDEX * 3 + 2];

  const rel = new Float32Array(facePx.length);
  for (let i = 0; i < count; i++) {
    const dx = facePx[i * 3] - bx;
    const dy = -(facePx[i * 3 + 1] - by);
    const dz = -(facePx[i * 3 + 2] - bz);
    rel[i * 3] = dx === 0 ? 0 : dx;
    rel[i * 3 + 1] = dy === 0 ? 0 : dy;
    rel[i * 3 + 2] = dz === 0 ? 0 : dz;
  }

  return rel;
}

/**
 * Posiciona os vertices da malha do oclusor na ancoragem da ponte nasal.
 */
export function posicionarOclusorRosto(
  positions: Float32Array,
  rel: Float32Array,
  anchor: { x: number; y: number; z: number },
  backPx: number
): void {
  const n = Math.min(positions.length, rel.length);
  for (let i = 0; i < n; i += 3) {
    positions[i] = anchor.x + rel[i];
    positions[i + 1] = anchor.y + rel[i + 1];
    positions[i + 2] = anchor.z + rel[i + 2] - backPx;
  }
}

/**
 * Cria a malha do elipsoide oclusor da cabeca (apenas escrita no buffer de profundidade).
 */
export function criarOclusorCabeca(): { mesh: THREE.Mesh; material: THREE.MeshBasicMaterial } {
  const geo = new THREE.SphereGeometry(1, 32, 24);
  const material = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: true,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.renderOrder = 0;
  return { mesh, material };
}

/**
 * Cria a malha do oclusor de malha facial a partir dos pontos do MediaPipe.
 */
export function criarOclusorRosto(): { mesh: THREE.Mesh; material: THREE.MeshBasicMaterial } {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(478 * 3), 3));
  const triangles = faceTriangles();
  if (triangles.length > 0) {
    geo.setIndex(triangles);
  }
  const material = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: true,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.renderOrder = 0;
  mesh.frustumCulled = false;
  mesh.visible = false;
  return { mesh, material };
}
