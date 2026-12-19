/**
 * @provotica/tryon - render/glb.ts
 *
 * Carregamento, normalizacao e configuracao de materiais para modelos GLB de oculos.
 * Centraliza e escala a armacao pela largura em mm.
 * Regras: sem travessao e sem emoji.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FRONT_PLANE_Z, EAR_REST_Y_MM, EAR_REST_Z_MM } from './layout';
import { fitTemplesToEar, frontWidthOf, splitTemplesAtHinges, type TempleFitInfo } from './hastes';
import { createGlassMaterial, isLensMesh, partTransparency, tintedLens } from './lentes';
import type { HasteMm } from './ajuste-hastes';

export interface OpcoesModeloGlb {
  frontWidthMm?: number;
  sizeScale?: number;
  depthScale?: number;
  lensOpacity?: number;
  lensColor?: THREE.ColorRepresentation;
  clippingPlane?: THREE.Plane;
  environment?: THREE.Texture | null;
}

export interface ModeloGlbNormalizado {
  root: THREE.Group;
  larguraMm: number;
  fitInfo: TempleFitInfo | null;
  pivots: { side: -1 | 1; pivot: THREE.Group }[];
  /** Dobradica e ponta de cada haste vistas de cima, em mm da armacao */
  hastesMm: Partial<Record<-1 | 1, HasteMm>>;
  sideTemples: { side: -1 | 1; mesh: THREE.Mesh }[];
  modelTemples: { side: -1 | 1; mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }[];
  materiais: THREE.Material[];
  texturas: THREE.Texture[];
}

/**
 * Carrega e faz o parse assincrono de um ArrayBuffer contendo um arquivo GLB.
 */
export async function carregarGlbBuffer(buffer: ArrayBuffer): Promise<THREE.Group> {
  const loader = new GLTFLoader();
  const gltf = await loader.parseAsync(buffer, '');
  return gltf.scene as THREE.Group;
}

/**
 * Carrega um modelo GLB a partir de uma URL publica.
 * Somente requisicao GET via fetch no proprio endereco do modelo recebido.
 */
export async function carregarGlbUrl(url: string): Promise<THREE.Group> {
  if (typeof window === 'undefined') {
    // Ambiente Node: se for caminho de arquivo no disco
    try {
      const fs = await import('node:fs/promises');
      const data = await fs.readFile(url);
      const arrayBuf = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
      return carregarGlbBuffer(arrayBuf);
    } catch {
      // Segue para fetch caso nao seja arquivo local
    }
  }

  const resposta = await fetch(url);
  if (!resposta.ok) {
    throw new Error(`Falha ao carregar modelo GLB (${resposta.status}): ${url}`);
  }
  const buffer = await resposta.arrayBuffer();
  return carregarGlbBuffer(buffer);
}

/**
 * Normaliza e prepara o modelo GLB: centraliza nos eixos X e Y, alinha a frente em Z = 8 mm,
 * ajusta as hastes ao descanso na orelha e configura os materiais de lentes e aros.
 */
export function normalizarModeloGlb(
  gltfScene: THREE.Group,
  opcoes: OpcoesModeloGlb = {}
): ModeloGlbNormalizado {
  gltfScene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(gltfScene);
  const widthUnits = frontWidthOf(gltfScene) || box.max.x - box.min.x || 1;
  const frontWidthMm = opcoes.frontWidthMm || 140;

  const sizeScale = opcoes.sizeScale ?? 1;
  const depthScale = opcoes.depthScale ?? 1;

  const k = (frontWidthMm / widthUnits) * sizeScale;
  const kz = k * depthScale;

  const fitInfo = fitTemplesToEar(gltfScene, {
    k,
    kz,
    centerY: (box.max.y + box.min.y) / 2,
    maxZ: box.max.z,
    frontPlaneZ: FRONT_PLANE_Z,
    earY: EAR_REST_Y_MM,
    earZ: EAR_REST_Z_MM,
  });

  let pivots: { side: -1 | 1; pivot: THREE.Group }[] = [];
  const hastesMm: Partial<Record<-1 | 1, HasteMm>> = {};
  if (fitInfo) {
    pivots = splitTemplesAtHinges(gltfScene, fitInfo);
    const centroX = (box.max.x + box.min.x) / 2;
    const hingeZ = FRONT_PLANE_Z + (fitInfo.zStart - box.max.z) * kz;
    for (const side of [-1, 1] as const) {
      const lado = fitInfo.sides[side];
      hastesMm[side] = {
        hingeX: Math.abs(lado.hingeX - centroX) * k,
        hingeZ,
        earX: Math.abs(lado.earX - centroX) * k,
        earZ: EAR_REST_Z_MM,
      };
    }
  }

  const wrapper = new THREE.Group();
  wrapper.add(gltfScene);
  gltfScene.position.set(-(box.max.x + box.min.x) / 2, -(box.max.y + box.min.y) / 2, -box.max.z);

  const root = new THREE.Group();
  root.add(wrapper);
  root.scale.set(k, k, kz);
  root.position.set(0, 0, FRONT_PLANE_Z);

  const sideTemples: { side: -1 | 1; mesh: THREE.Mesh }[] = [];
  const modelTemples: { side: -1 | 1; mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }[] = [];
  const materiais: THREE.Material[] = [];
  const texturas: THREE.Texture[] = [];

  gltfScene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;

    const oldMat = mesh.material as THREE.MeshStandardMaterial;
    const map = oldMat?.map ?? null;
    if (map) {
      map.colorSpace = THREE.SRGBColorSpace;
      texturas.push(map);
    }

    const isLens = isLensMesh(mesh.name, mesh.parent?.name, oldMat?.name);

    let mat: THREE.Material;
    if (isLens) {
      const hasAlphaMap = Boolean(map && oldMat?.transparent);
      const tint = hasAlphaMap ? null : tintedLens(oldMat);
      const lensOpacity =
        opcoes.lensOpacity ??
        (hasAlphaMap
          ? oldMat?.opacity ?? 1
          : tint
            ? tint.opacity
            : oldMat?.opacity && oldMat.opacity < 1
              ? oldMat.opacity
              : 0.15);
      const lensColor =
        opcoes.lensColor ??
        (hasAlphaMap
          ? oldMat?.color?.clone() ?? 0xffffff
          : tint
            ? tint.color
            : oldMat?.color ?? 0xf4f8fc);
      mat = createGlassMaterial(opcoes.environment ?? null, lensOpacity, lensColor, map);
      mesh.renderOrder = 2;
      mesh.geometry.normalizeNormals();
    } else {
      const look = partTransparency(oldMat as THREE.MeshPhysicalMaterial);
      mat = new THREE.MeshStandardMaterial({
        map,
        // recorte por alfa (glTF alphaMode MASK) e transparencia de plaquetas/marcas (Otica Sao Jose)
        alphaTest: look.alphaTest,
        transparent: look.transparent,
        opacity: look.opacity,
        color: oldMat?.color ? oldMat.color.clone() : new THREE.Color(0xffffff),
        normalMap: oldMat?.normalMap ?? null,
        roughness: map ? 0.55 : Math.min(oldMat?.roughness ?? 0.55, 0.7),
        metalness: map ? 0.05 : oldMat?.metalness ?? 0.05,
        side: THREE.DoubleSide,
        depthWrite: look.depthWrite,
      });
      if (look.transparent) {
        mesh.renderOrder = 3;
      }
      if (oldMat?.normalMap) {
        texturas.push(oldMat.normalMap);
      }
    }

    if (opcoes.clippingPlane) {
      mat.clippingPlanes = [opcoes.clippingPlane];
    }

    const templeSide = mesh.userData.templeSide as -1 | 1 | undefined;
    if (templeSide) {
      mesh.renderOrder = -1;
      sideTemples.push({ side: templeSide, mesh });
    } else if (
      mesh.name === 'templeL' ||
      mesh.name === 'templeR' ||
      /haste_esquerda/i.test(mesh.name) ||
      /haste_direita/i.test(mesh.name)
    ) {
      // Fallback para modelos sem recorte geometrico: usa o lado real em X para nao inverter esquerda/direita
      mesh.geometry.computeBoundingBox();
      const bb = mesh.geometry.boundingBox;
      const cx = bb ? (bb.min.x + bb.max.x) / 2 : 0;
      const side: -1 | 1 =
        Math.abs(cx) > 1e-4
          ? cx > 0
            ? 1
            : -1
          : mesh.name === 'templeL' || /haste_esquerda/i.test(mesh.name)
            ? -1
            : 1;
      mat.transparent = true;
      modelTemples.push({ side, mesh, mat: mat as THREE.MeshStandardMaterial });
    }

    mesh.material = mat;
    materiais.push(mat);
    oldMat?.dispose();
  });

  return {
    root,
    larguraMm: frontWidthMm,
    fitInfo,
    pivots,
    hastesMm,
    sideTemples,
    modelTemples,
    materiais,
    texturas,
  };
}
