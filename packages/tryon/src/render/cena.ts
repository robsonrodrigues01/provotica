/**
 * @provotica/tryon - render/cena.ts
 *
 * Montagem e configuracao da cena Three.js, camera ortografica, iluminacao,
 * oclusores e plano de fundo para video ou foto.
 * Regras: sem travessao e sem emoji.
 */

import * as THREE from 'three';
import { criarOclusorCabeca, criarOclusorRosto, criarReceptorSombra } from './oclusor';
import { FOCAL_PER_LONG_SIDE } from './layout';
import { OPACIDADE_SOMBRA, quadroDaSombra, type Vetor3 } from './sombra-contato';
import type { AjusteLuz } from './luz-ambiente';
import { CamadaCabelo } from './camada-cabelo';

export interface CenaTryon {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  bgScene: THREE.Scene;
  overlayScene: THREE.Scene;
  bgCamera: THREE.OrthographicCamera;
  glassesGroup: THREE.Group;
  occluderMesh: THREE.Mesh;
  faceOccluderMesh: THREE.Mesh;
  templeClip: THREE.Plane;
  definirFonteFundo: (fonte: CanvasImageSource | null, espelhado?: boolean) => void;
  atualizarFundo: () => void;
  atualizarCamera: (anchorZ: number) => void;
  distanciaFocalPx: () => number;
  ajustarLuz: (ajuste: AjusteLuz) => void;
  camadaCabelo: CamadaCabelo;
  receptorSombra: THREE.Mesh;
  receptorSombraMaterial: THREE.ShadowMaterial;
  ajustarSombra: (centro: Vetor3, escala: number) => void;
  redimensionarCena: (largura: number, altura: number) => void;
  destruirCena: () => void;
}

export function criarCenaTryon(larguraInicial = 640, alturaInicial = 480): CenaTryon {
  const scene = new THREE.Scene();

  // Iluminacao neutra para os modelos 3D
  const ambientLight = new THREE.AmbientLight(0xffffff, 1.6);
  scene.add(ambientLight);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
  keyLight.position.set(-200, 400, 600);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.5;
  keyLight.shadow.radius = 4;
  scene.add(keyLight);
  scene.add(keyLight.target);

  // Camera em perspectiva da Otica Sao Jose (~65 graus no lado maior):
  // no plano da ponte nasal (z = anchorZ) a escala e 1 px por unidade; ao virar o rosto o lado distante encolhe.
  let currentWidth = larguraInicial;
  let currentHeight = alturaInicial;
  let lastAnchorZ = 0;

  function distanciaFocalPx(): number {
    return FOCAL_PER_LONG_SIDE * Math.max(currentWidth, currentHeight);
  }

  const camera = new THREE.PerspectiveCamera(50, larguraInicial / Math.max(1, alturaInicial), 1, 10000);

  function atualizarCamera(anchorZ: number): void {
    lastAnchorZ = anchorZ;
    const f = distanciaFocalPx();
    camera.aspect = currentWidth / Math.max(1, currentHeight);
    camera.fov = (2 * Math.atan(currentHeight / 2 / f) * 180) / Math.PI;
    camera.near = 1;
    camera.far = f + 10000;
    camera.position.set(currentWidth / 2, -currentHeight / 2, anchorZ + f);
    camera.lookAt(currentWidth / 2, -currentHeight / 2, anchorZ);
    camera.updateProjectionMatrix();
  }
  atualizarCamera(0);

  // Camera ortografica exclusiva para o fundo (video/foto sem distorcao de perspectiva)
  const bgCamera = new THREE.OrthographicCamera(0, larguraInicial, 0, -alturaInicial, -2000, 2000);
  bgCamera.position.set(0, 0, 500);
  bgCamera.lookAt(0, 0, 0);
  const bgScene = new THREE.Scene();
  const overlayScene = new THREE.Scene();

  // Oclusor elipsoide da cabeca
  const { mesh: occluderMesh, material: occluderMaterial } = criarOclusorCabeca();
  scene.add(occluderMesh);

  // Oclusor da malha facial
  const { mesh: faceOccluderMesh, material: faceMaterial } = criarOclusorRosto();
  scene.add(faceOccluderMesh);

  // Sombra da armacao sobre a pele (colada na malha do rosto, sem recuo)
  const { mesh: receptorSombra, material: receptorSombraMaterial } = criarReceptorSombra(OPACIDADE_SOMBRA);
  scene.add(receptorSombra);

  function ajustarSombra(centro: Vetor3, escala: number) {
    const q = quadroDaSombra(centro, escala);
    keyLight.position.set(q.luz.x, q.luz.y, q.luz.z);
    keyLight.target.position.set(q.alvo.x, q.alvo.y, q.alvo.z);
    const c = keyLight.shadow.camera;
    c.left = q.esquerda;
    c.right = q.direita;
    c.top = q.topo;
    c.bottom = q.base;
    c.near = q.perto;
    c.far = q.longe;
    c.updateProjectionMatrix();
    keyLight.target.updateMatrixWorld();
  }

  // Plano de corte para as hastes
  const templeClip = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

  // Grupo principal das armacoes (gira e translada com a cabeca)
  const glassesGroup = new THREE.Group();
  glassesGroup.renderOrder = 1;
  scene.add(glassesGroup);

  // Fundo composto (video ou foto) em canvas unico
  let fonteFundo: CanvasImageSource | null = null;
  let fundoEspelhado = true;
  let bgTexture: THREE.Texture | null = null;
  const bgGeometry = new THREE.PlaneGeometry(1, 1);
  const bgMaterial = new THREE.MeshBasicMaterial({
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const bgMesh = new THREE.Mesh(bgGeometry, bgMaterial);
  bgMesh.position.set(larguraInicial / 2, -alturaInicial / 2, -500);
  bgMesh.renderOrder = -100;
  bgMesh.visible = false;
  bgScene.add(bgMesh);

  // Cabelo da franja por cima da armacao (usa o mesmo video e a mesma geometria do fundo)
  const camadaCabelo = new CamadaCabelo(bgGeometry);
  overlayScene.add(camadaCabelo.mesh);

  let ultimoVideoW = 0;
  let ultimoVideoH = 0;

  function ajustarGeometriaFundo() {
    if (!fonteFundo || currentWidth <= 0 || currentHeight <= 0) {
      bgMesh.visible = false;
      return;
    }

    const sw = Number((fonteFundo as any).videoWidth || (fonteFundo as any).naturalWidth || (fonteFundo as any).width || currentWidth);
    const sh = Number((fonteFundo as any).videoHeight || (fonteFundo as any).naturalHeight || (fonteFundo as any).height || currentHeight);

    if (sw <= 0 || sh <= 0) {
      bgMesh.visible = false;
      return;
    }

    const escalaCover = Math.max(currentWidth / sw, currentHeight / sh);
    const gw = sw * escalaCover;
    const gh = sh * escalaCover;

    bgMesh.scale.set(fundoEspelhado ? -gw : gw, gh, 1);
    bgMesh.position.set(currentWidth / 2, -currentHeight / 2, -500);
    bgMesh.visible = true;
    camadaCabelo.sincronizarComFundo(bgMesh);
  }

  function definirFonteFundo(fonte: CanvasImageSource | null, espelhado = true) {
    fonteFundo = fonte;
    fundoEspelhado = espelhado;
    ultimoVideoW = 0;
    ultimoVideoH = 0;

    if (!fonte) {
      bgMesh.visible = false;
      camadaCabelo.definirVideo(null);
      if (bgTexture) {
        bgTexture.dispose();
        bgTexture = null;
        bgMaterial.map = null;
        bgMaterial.needsUpdate = true;
      }
      return;
    }

    // ImageBitmap vira textura de cabeca para baixo no three.js (flipY e ignorado para ele):
    // desenhamos num canvas 2D comum e usamos CanvasTexture, que respeita a orientacao.
    let fonteEfetiva: CanvasImageSource = fonte;
    if (typeof ImageBitmap !== 'undefined' && fonte instanceof ImageBitmap && typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = fonte.width;
      c.height = fonte.height;
      c.getContext('2d')?.drawImage(fonte, 0, 0);
      fonteEfetiva = c;
    }

    if (!bgTexture || bgTexture.image !== fonteEfetiva) {
      bgTexture?.dispose();
      if (typeof HTMLVideoElement !== 'undefined' && fonteEfetiva instanceof HTMLVideoElement) {
        bgTexture = new THREE.VideoTexture(fonteEfetiva);
      } else if (typeof HTMLCanvasElement !== 'undefined' && fonteEfetiva instanceof HTMLCanvasElement) {
        bgTexture = new THREE.CanvasTexture(fonteEfetiva);
      } else {
        bgTexture = new THREE.Texture(fonteEfetiva as any);
      }
      bgTexture.colorSpace = THREE.SRGBColorSpace;
      bgTexture.minFilter = THREE.LinearFilter;
      bgTexture.magFilter = THREE.LinearFilter;
      bgTexture.needsUpdate = true;
      bgMaterial.map = bgTexture;
      bgMaterial.needsUpdate = true;
    }
    camadaCabelo.definirVideo(bgTexture);

    ajustarGeometriaFundo();
  }

  function ajustarLuz(ajuste: AjusteLuz) {
    ambientLight.intensity = ajuste.ambiente;
    keyLight.intensity = ajuste.chave;
    ambientLight.color.setRGB(ajuste.cor[0], ajuste.cor[1], ajuste.cor[2]);
    keyLight.color.setRGB(ajuste.cor[0], ajuste.cor[1], ajuste.cor[2]);
  }

  function atualizarFundo() {
    if (!fonteFundo) {
      if (bgMesh.visible) bgMesh.visible = false;
      return;
    }

    const sw = Number((fonteFundo as any).videoWidth || (fonteFundo as any).naturalWidth || (fonteFundo as any).width || 0);
    const sh = Number((fonteFundo as any).videoHeight || (fonteFundo as any).naturalHeight || (fonteFundo as any).height || 0);

    if (sw > 0 && sh > 0 && (sw !== ultimoVideoW || sh !== ultimoVideoH || !bgMesh.visible)) {
      ultimoVideoW = sw;
      ultimoVideoH = sh;
      ajustarGeometriaFundo();
    }

    if (bgTexture && bgMesh.visible) {
      bgTexture.needsUpdate = true;
    }
    camadaCabelo.sincronizarComFundo(bgMesh);
  }

  function redimensionarCena(largura: number, altura: number) {
    if (largura <= 0 || altura <= 0) return;
    currentWidth = largura;
    currentHeight = altura;

    bgCamera.left = 0;
    bgCamera.right = largura;
    bgCamera.top = 0;
    bgCamera.bottom = -altura;
    bgCamera.updateProjectionMatrix();

    atualizarCamera(lastAnchorZ);
    ajustarGeometriaFundo();
  }

  function destruirCena() {
    if (bgTexture) {
      bgTexture.dispose();
      bgTexture = null;
    }
    camadaCabelo.dispose();
    bgGeometry.dispose();
    bgMaterial.dispose();

    occluderMesh.geometry.dispose();
    occluderMaterial.dispose();

    faceOccluderMesh.geometry.dispose();
    faceMaterial.dispose();

    receptorSombra.geometry.dispose();
    receptorSombraMaterial.dispose();
    keyLight.shadow.dispose();

    ambientLight.dispose();
    keyLight.dispose();
  }

  return {
    scene,
    camera,
    bgScene,
    overlayScene,
    bgCamera,
    glassesGroup,
    occluderMesh,
    faceOccluderMesh,
    templeClip,
    definirFonteFundo,
    atualizarFundo,
    atualizarCamera,
    distanciaFocalPx,
    ajustarLuz,
    camadaCabelo,
    receptorSombra,
    receptorSombraMaterial,
    ajustarSombra,
    redimensionarCena,
    destruirCena,
  };
}
