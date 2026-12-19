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
 * Desfaz a perspectiva nos pontos do rosto (que ja estao projetados na imagem em x, y)
 * para que caiam exatamente no lugar certo sob a camera em perspectiva (distancia focal f).
 */
export function unprojectToImage(
  positions: Float32Array,
  cx: number,
  cy: number,
  anchorZ: number,
  f: number
): void {
  if (!(f > 0)) return;
  for (let i = 0; i < positions.length; i += 3) {
    const k = (f - (positions[i + 2] - anchorZ)) / f;
    positions[i] = cx + (positions[i] - cx) * k;
    positions[i + 1] = cy + (positions[i + 1] - cy) * k;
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

/**
 * Cria a malha que recebe a sombra da armacao: mesma geometria do rosto, mas colada na
 * pele (sem o recuo do oclusor). So desenha a sombra; o resto e transparente.
 */
export function criarReceptorSombra(opacidade: number): { mesh: THREE.Mesh; material: THREE.ShadowMaterial } {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(478 * 3), 3));
  const triangles = faceTriangles();
  if (triangles.length > 0) {
    geo.setIndex(triangles);
  }
  const material = new THREE.ShadowMaterial({ opacity: opacidade, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  mesh.renderOrder = 0.5;
  mesh.frustumCulled = false;
  mesh.visible = false;
  return { mesh, material };
}
