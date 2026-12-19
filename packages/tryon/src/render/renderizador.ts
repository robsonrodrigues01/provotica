/**
 * @provotica/tryon - render/renderizador.ts
 *
 * Implementacao do RenderizadorOculos com Three.js 0.174.0.
 * Responsavel pela composicao em canvas unico de video/foto e oculos 3D,
 * oclusao facial, reflexos de lentes e descarte total de recursos de GPU.
 * Regras: sem travessao e sem emoji.
 */

import * as THREE from 'three';
import type { PoseCabeca, RenderizadorOculos as IRenderizadorOculos, ResultadoFace } from '../tipos';
import { ErroProvador } from '../tipos';
import { criarCenaTryon, type CenaTryon } from './cena';
import { AJUSTE_NEUTRO, ajusteDeLuz, medirLuz, suavizarLuz, type MedidaLuz } from './luz-ambiente';
import { carregarGlbUrl, normalizarModeloGlb, type ModeloGlbNormalizado } from './glb';
import {
  farTempleOpacity,
  templeVisibleMm,
  EAR_REST_Z_MM,
  FRAME_LOWER_MM,
  FRONT_PLANE_Z,
} from './layout';
import { BRIDGE_INDEX, posicionarOclusorRosto, unprojectToImage, FACE_OCCLUDER_BACK_MM } from './oclusor';
import { createLensEnvironment } from './lentes';
import type { MascaraCabelo } from '../deteccao/cabelo';
import { zonaDaFranja } from './oclusao-cabelo';
import { anguloAberturaHaste, type CabecaMm } from './ajuste-hastes';
import type { DimensoesOclusor } from './layout';
import { OPACIDADE_SOMBRA } from './sombra-contato';
import { cabecaNaCena, pontoNaCena, rostoRelativoNaCena, type VistaCena } from './rosto-na-cena';

export interface OpcoesRenderizador {
  pixelRatioMax?: number;
  espelhado?: boolean;
}

export class RenderizadorOculos implements IRenderizadorOculos {
  private container: HTMLElement;
  private canvas: HTMLCanvasElement;
  private canvasProprio = false;
  private renderer: THREE.WebGLRenderer | null = null;
  private cenaTryon: CenaTryon | null = null;
  private modeloAtivo: ModeloGlbNormalizado | null = null;
  private destruido = false;
  private resizeObserver: ResizeObserver | null = null;
  private fonte: CanvasImageSource | null = null;

  private largura = 640;
  private altura = 480;
  private dpr = 1;
  private espelhado = true;
  private pixelRatioMax = 2;

  private faceRel: Float32Array | null = null;
  private ultimoRosto: ResultadoFace | null = null;
  private lensEnvironment: THREE.WebGLRenderTarget | null = null;
  private lensEnvironmentFalhou = false;

  constructor(container: HTMLElement, opcoes?: OpcoesRenderizador) {
    this.container = container;
    this.espelhado = opcoes?.espelhado ?? true;
    this.pixelRatioMax = Math.max(1, Math.min(2, opcoes?.pixelRatioMax ?? 2));

    if (typeof window !== 'undefined') {
      this.dpr = Math.max(1, Math.min(this.pixelRatioMax, window.devicePixelRatio || 1));
    }

    if (typeof HTMLCanvasElement !== 'undefined' && container instanceof HTMLCanvasElement) {
      this.canvas = container;
    } else if (container && typeof container.querySelector === 'function' && container.querySelector('canvas')) {
      this.canvas = container.querySelector('canvas')!;
    } else if (typeof document !== 'undefined') {
      this.canvas = document.createElement('canvas');
      this.canvas.className = 'provotica-render-canvas';
      this.canvas.style.width = '100%';
      this.canvas.style.height = '100%';
      this.canvas.style.display = 'block';
      this.container?.appendChild(this.canvas);
      this.canvasProprio = true;
    } else {
      // Mock para ambiente sem DOM
      this.canvas = { width: 640, height: 480, style: {} } as any;
    }

    const cWidth = container?.clientWidth || 0;
    const cHeight = container?.clientHeight || 0;
    this.largura = cWidth > 0 ? cWidth : (this.canvasProprio ? 640 : (this.canvas.width || 640));
    this.altura = cHeight > 0 ? cHeight : (this.canvasProprio ? 480 : (this.canvas.height || 480));

    this.inicializarThree();

    if (typeof ResizeObserver !== 'undefined' && this.container) {
      this.resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = Math.round(entry.contentRect.width || this.container.clientWidth);
          const h = Math.round(entry.contentRect.height || this.container.clientHeight);
          if (w > 0 && h > 0 && (w !== this.largura || h !== this.altura)) {
            const dpr = typeof window !== 'undefined' ? Math.max(1, Math.min(this.pixelRatioMax, window.devicePixelRatio || 1)) : 1;
            this.redimensionar(w, h, dpr);
          }
        }
      });
      this.resizeObserver.observe(this.container);
    }
  }

  private inicializarThree(): void {
    if (typeof window === 'undefined') return;

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      this.renderer.setPixelRatio(this.dpr);
      this.renderer.localClippingEnabled = true;
      this.renderer.sortObjects = true;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.setSize(this.largura, this.altura, false);

      this.cenaTryon = criarCenaTryon(this.largura, this.altura);
    } catch (err) {
      console.warn('[RenderizadorOculos] Falha ao criar contexto WebGL:', err);
    }
  }

  public async carregarGlb(url: string, opcoes?: { larguraMm?: number }): Promise<{ larguraMm: number }> {
    if (this.destruido) {
      throw new ErroProvador('glb_falhou', 'Renderizador ja foi destruido.');
    }

    try {
      this.limparOculos();
      this.aberturaHaste = { [-1]: 0, [1]: 0 } as Record<-1 | 1, number>;
      const gltfScene = await carregarGlbUrl(url);

      const clippingPlane = this.cenaTryon?.templeClip;
      let environment: THREE.Texture | null = null;
      if (this.renderer && !this.lensEnvironmentFalhou) {
        try {
          this.lensEnvironment ??= createLensEnvironment(this.renderer);
          environment = this.lensEnvironment.texture;
        } catch {
          this.lensEnvironmentFalhou = true;
        }
      }
      this.modeloAtivo = normalizarModeloGlb(gltfScene, {
        frontWidthMm: opcoes?.larguraMm && opcoes.larguraMm > 0 ? opcoes.larguraMm : 140,
        clippingPlane,
        environment,
      });

      if (this.cenaTryon) {
        this.cenaTryon.glassesGroup.add(this.modeloAtivo.root);
      }
      // So a armacao projeta sombra; as lentes (vidro) nao.
      this.modeloAtivo.root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        const mat = mesh.material as THREE.Material | undefined;
        if (mesh.isMesh && mat && (mat as THREE.MeshStandardMaterial).isMeshStandardMaterial && !(mat as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) {
          mesh.castShadow = true;
        }
      });

      this.desenhar();
      return { larguraMm: this.modeloAtivo.larguraMm };
    } catch (err) {
      this.limparOculos();
      throw new ErroProvador('glb_falhou', `Falha ao carregar modelo 3D: ${err}`);
    }
  }

  public definirFonte(fonte: CanvasImageSource | null, espelhado?: boolean): void {
    if (this.destruido) return;
    if (fonte !== this.fonte) {
      // Outra camera ou foto: a luz medida antes nao vale mais.
      this.luzMedida = null;
      this.luzUltimaLeitura = Number.NEGATIVE_INFINITY;
      this.cenaTryon?.ajustarLuz(AJUSTE_NEUTRO);
    }
    this.fonte = fonte;
    if (espelhado !== undefined) {
      this.espelhado = espelhado;
    }
    this.cenaTryon?.definirFonteFundo(fonte, this.espelhado);
  }

  private opacidadeOculos = 1.0;
  private opacidadeAlvo = 1.0;

  private mascaraCabelo: MascaraCabelo | null = null;

  /** Mascara de cabelo mais recente; so sobe para a GPU quando e uma mascara nova. */
  public definirCabelo(mascara: MascaraCabelo | null): void {
    if (this.destruido || !this.cenaTryon || mascara === this.mascaraCabelo) return;
    this.mascaraCabelo = mascara;
    this.cenaTryon.camadaCabelo.definirMascara(mascara ? mascara.mascara : null, mascara ? mascara.caixa : null);
  }

  public ocultarOculos(imediato = false): void {
    this.cenaTryon?.camadaCabelo.definirZona(null);
    if (imediato) {
      this.opacidadeAlvo = 0;
      this.opacidadeOculos = 0;
      if (this.cenaTryon) {
        this.cenaTryon.glassesGroup.visible = false;
        this.cenaTryon.occluderMesh.visible = false;
        this.cenaTryon.faceOccluderMesh.visible = false;
        this.cenaTryon.receptorSombra.visible = false;
      }
      return;
    }
    this.opacidadeAlvo = 0;
  }

  public aplicarPose(pose: PoseCabeca, rosto: ResultadoFace | null, tamanhoPercent: number): void {
    if (this.destruido || !this.cenaTryon) return;
    const { glassesGroup, occluderMesh, faceOccluderMesh, templeClip } = this.cenaTryon;

    this.ultimoRosto = rosto;

    let sw = this.largura;
    let sh = this.altura;
    if (this.fonte) {
      const fw = Number((this.fonte as any).videoWidth || (this.fonte as any).naturalWidth || (this.fonte as any).width || 0);
      const fh = Number((this.fonte as any).videoHeight || (this.fonte as any).naturalHeight || (this.fonte as any).height || 0);
      if (fw > 0 && fh > 0) {
        sw = fw;
        sh = fh;
      }
    }

    const escalaCover = Math.max(this.largura / sw, this.altura / sh);
    const gw = sw * escalaCover;
    const gh = sh * escalaCover;
    const vista: VistaCena = { largura: this.largura, altura: this.altura, gw, gh, espelhado: this.espelhado };

    // pose.escala vem em pixels do quadro do detector (que pode ter sido reduzido p/ 640px).
    // Converte da resolucao do detector para pixels da cena, nao da resolucao cheia do video.
    const larguraDet = rosto && rosto.larguraFrame > 0 ? rosto.larguraFrame : sw;
    const alturaDet = rosto && rosto.alturaFrame > 0 ? rosto.alturaFrame : sh;
    const escalaParaCena = gw / larguraDet;

    // 1. Escala (fator base ajustado pelo percentual e proporção da tela)
    const fatorTamanho = Math.max(0.5, Math.min(2.0, tamanhoPercent / 100));
    const escalaFinal = (pose.escala || 1.0) * escalaParaCena * fatorTamanho;
    glassesGroup.scale.set(escalaFinal, escalaFinal, escalaFinal);

    // 2. Posicao no viewport
    let tx = 0;
    let ty = 0;
    let tz = 0;

    if (rosto && rosto.pontos && rosto.pontos.length >= 478 * 3) {
      const idx = BRIDGE_INDEX * 3;
      const ponte = pontoNaCena(rosto.pontos[idx], rosto.pontos[idx + 1], rosto.pontos[idx + 2], vista);
      tx = ponte.x;
      ty = ponte.y;
      tz = ponte.z;
    } else {
      const px = pose.posicao[0];
      const py = pose.posicao[1];
      const pz = pose.posicao[2];

      if (this.espelhado) {
        tx = this.largura / 2 + (0.5 - (px / larguraDet)) * gw;
      } else {
        tx = this.largura / 2 + ((px / larguraDet) - 0.5) * gw;
      }
      ty = -this.altura / 2 + (0.5 - (py / alturaDet)) * gh;
      tz = pz * escalaParaCena || 0;
    }

    // 3. Rotacao da cabeca (quaternion) e perspectiva centrada na ponte nasal
    this.cenaTryon.atualizarCamera(tz);
    const q = new THREE.Quaternion(
      pose.rotacao[0],
      this.espelhado ? -pose.rotacao[1] : pose.rotacao[1],
      this.espelhado ? -pose.rotacao[2] : pose.rotacao[2],
      pose.rotacao[3]
    );

    glassesGroup.quaternion.copy(q);

    // Deslocamento vertical ao longo do nariz (rotacionado com a cabeca)
    const lower = new THREE.Vector3(0, -FRAME_LOWER_MM * escalaFinal, 0).applyQuaternion(q);
    glassesGroup.position.set(tx + lower.x, ty + lower.y, tz + lower.z);

    // 4. Extracao de Euler para oclusao lateral das hastes
    const euler = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    const yaw = euler.y;

    // Recorte das hastes conforme giro
    glassesGroup.updateMatrixWorld(true);
    const len = Math.min(templeVisibleMm(yaw), FRONT_PLANE_Z - EAR_REST_Z_MM + 1);
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(glassesGroup.quaternion);
    const pt = glassesGroup.localToWorld(new THREE.Vector3(0, 0, FRONT_PLANE_Z - len));
    templeClip.setFromNormalAndCoplanarPoint(n, pt);

    if (this.modeloAtivo) {
      for (const t of this.modeloAtivo.modelTemples) {
        t.mat.opacity = farTempleOpacity(t.side, yaw);
        t.mesh.visible = t.mat.opacity > 0.01;
      }
      for (const t of this.modeloAtivo.sideTemples) {
        t.mesh.visible = farTempleOpacity(t.side, yaw) > 0.5;
      }
    }

    // 5. Oclusor elipsoide da cabeca, medido do rosto (escala original antes de iris/espelho)
    const pxPorMmRosto = (pose.escalaCabeca ?? pose.escala ?? 1.0) * escalaParaCena;
    if (rosto && rosto.pontos && rosto.pontos.length >= 478 * 3) {
      // Mesma conversao (e mesmo espelhamento) da armacao e do video de fundo.
      this.faceRel = rostoRelativoNaCena(rosto.pontos, vista);
    }
    if (rosto && rosto.pontos && rosto.pontos.length >= 478 * 3) {
      this.cenaTryon.camadaCabelo.definirZona(zonaDaFranja(rosto.pontos));
    }
    const ehVideo = typeof HTMLVideoElement !== 'undefined' && this.fonte instanceof HTMLVideoElement;
    const occDims = cabecaNaCena(pxPorMmRosto, this.faceRel);
    occluderMesh.scale.set(occDims.radiusX, occDims.radiusY, occDims.radiusZ);
    this.ajustarHastes(occDims, escalaFinal, !ehVideo);
    occluderMesh.quaternion.copy(q);

    const localOffset = new THREE.Vector3(0, occDims.offsetY, occDims.offsetZ).applyQuaternion(q);
    occluderMesh.position.set(tx + localOffset.x, ty + localOffset.y, tz + localOffset.z);
    occluderMesh.visible = true;

    // 6. Oclusor da malha facial do MediaPipe (desfaz perspectiva para alinhar a imagem)
    if (this.faceRel && faceOccluderMesh) {
      const f = this.cenaTryon.distanciaFocalPx();
      const cx = this.largura / 2;
      const cy = -this.altura / 2;
      const attr = faceOccluderMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      if (attr) {
        posicionarOclusorRosto(
          attr.array as Float32Array,
          this.faceRel,
          { x: tx, y: ty, z: tz },
          FACE_OCCLUDER_BACK_MM * pxPorMmRosto
        );
        unprojectToImage(attr.array as Float32Array, cx, cy, tz, f);
        attr.needsUpdate = true;
        faceOccluderMesh.visible = true;
      }

      // Receptor da sombra: a mesma malha, colada na pele (sem recuo).
      const attrSombra = this.cenaTryon.receptorSombra.geometry.getAttribute('position') as THREE.BufferAttribute;
      if (attrSombra) {
        posicionarOclusorRosto(attrSombra.array as Float32Array, this.faceRel, { x: tx, y: ty, z: tz }, 0);
        unprojectToImage(attrSombra.array as Float32Array, cx, cy, tz, f);
        attrSombra.needsUpdate = true;
        this.cenaTryon.receptorSombra.visible = true;
      }
      this.cenaTryon.ajustarSombra(glassesGroup.position, escalaFinal);
    }

    this.opacidadeAlvo = 1.0;
    if (!ehVideo) {
      this.opacidadeOculos = 1.0;
      this.aplicarOpacidadeMateriais();
    }
    glassesGroup.visible = true;
  }

  private aplicarOpacidadeMateriais(): void {
    if (!this.modeloAtivo || !this.cenaTryon) return;
    this.cenaTryon.receptorSombraMaterial.opacity = OPACIDADE_SOMBRA * this.opacidadeOculos;
    for (const mat of this.modeloAtivo.materiais) {
      if ('opacity' in mat) {
        const m = mat as THREE.Material & { opacity: number; transparent: boolean };
        if (m.userData.opacidadeBase === undefined) {
          m.userData.opacidadeBase = m.opacity;
          m.userData.transparenteBase = m.transparent;
        }
        m.opacity = (m.userData.opacidadeBase as number) * this.opacidadeOculos;
        m.transparent = this.opacidadeOculos < 0.999 ? true : Boolean(m.userData.transparenteBase);
      }
    }
  }

  private aberturaHaste: Record<-1 | 1, number> = { [-1]: 0, [1]: 0 } as Record<-1 | 1, number>;

  /**
   * Gira cada haste na dobradica ate encostar na cabeca medida do rosto.
   * A cabeca vem em pixels e a armacao em mm dela, por isso divide pela escala da armacao.
   */
  private ajustarHastes(cabecaPx: DimensoesOclusor, escalaArmacao: number, imediato = false): void {
    if (!this.modeloAtivo || !(escalaArmacao > 0)) return;
    const cabeca: CabecaMm = {
      meiaLargura: cabecaPx.radiusX / escalaArmacao,
      meiaProfundidade: cabecaPx.radiusZ / escalaArmacao,
      centroZ: cabecaPx.offsetZ / escalaArmacao,
    };
    for (const { side, pivot } of this.modeloAtivo.pivots) {
      const haste = this.modeloAtivo.hastesMm[side];
      if (!haste) continue;
      const alvo = anguloAberturaHaste(haste, cabeca);
      // Suaviza no video para a haste nao tremer; em foto aplica direto.
      this.aberturaHaste[side] = imediato ? alvo : this.aberturaHaste[side] + (alvo - this.aberturaHaste[side]) * 0.3;
      // Haste aponta para Z negativo: girar em Y por -lado abre para fora.
      pivot.rotation.y = -side * this.aberturaHaste[side];
    }
  }

  public desenhar(): void {
    if (this.destruido || !this.renderer || !this.cenaTryon) return;

    if (this.modeloAtivo) {
      if (Math.abs(this.opacidadeOculos - this.opacidadeAlvo) > 0.01) {
        this.opacidadeOculos += (this.opacidadeAlvo - this.opacidadeOculos) * 0.25;
        if (Math.abs(this.opacidadeOculos - this.opacidadeAlvo) <= 0.01) {
          this.opacidadeOculos = this.opacidadeAlvo;
        }
        if (this.opacidadeOculos < 0.05 && this.opacidadeAlvo === 0) {
          this.opacidadeOculos = 0;
          this.cenaTryon.glassesGroup.visible = false;
          this.cenaTryon.occluderMesh.visible = false;
          this.cenaTryon.faceOccluderMesh.visible = false;
          this.cenaTryon.receptorSombra.visible = false;
        } else {
          this.cenaTryon.glassesGroup.visible = true;
        }
        this.aplicarOpacidadeMateriais();
      }
    }

    this.atualizarLuzAmbiente();
    this.cenaTryon.atualizarFundo();
    this.renderer.autoClear = false;
    this.renderer.clear();
    this.renderer.render(this.cenaTryon.bgScene, this.cenaTryon.bgCamera);
    this.renderer.clearDepth();
    this.renderer.render(this.cenaTryon.scene, this.cenaTryon.camera);
    if (this.cenaTryon.camadaCabelo.mesh.visible) {
      this.renderer.render(this.cenaTryon.overlayScene, this.cenaTryon.bgCamera);
    }
  }

  private luzMedida: MedidaLuz | null = null;

  /** Luminancia suavizada do quadro, ou null enquanto nao houver leitura. */
  public luminanciaAtual(): number | null {
    return this.luzMedida ? this.luzMedida.luminancia : null;
  }

  private luzUltimaLeitura = Number.NEGATIVE_INFINITY;
  private luzCanvas: HTMLCanvasElement | null = null;

  /**
   * Le uma miniatura do quadro a cada 400 ms e ajusta as luzes da cena.
   * Qualquer falha (sem canvas, quadro ainda vazio) deixa a luz como esta.
   */
  private atualizarLuzAmbiente(): void {
    if (!this.fonte || !this.cenaTryon || typeof document === 'undefined') return;
    const agora = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (agora - this.luzUltimaLeitura < 400) return;
    this.luzUltimaLeitura = agora;

    try {
      const fonte = this.fonte as any;
      const largura = Number(fonte.videoWidth || fonte.naturalWidth || fonte.width || 0);
      if (largura <= 0) return;
      if (!this.luzCanvas) {
        this.luzCanvas = document.createElement('canvas');
        this.luzCanvas.width = 16;
        this.luzCanvas.height = 16;
      }
      const ctx = this.luzCanvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(this.fonte, 0, 0, 16, 16);
      const nova = medirLuz(ctx.getImageData(0, 0, 16, 16).data);
      if (!nova) return;
      this.luzMedida = suavizarLuz(this.luzMedida, nova);
      this.cenaTryon.ajustarLuz(ajusteDeLuz(this.luzMedida));
    } catch {
      // Quadro indisponivel neste instante: mantem a luz anterior.
    }
  }

  public redimensionar(largura: number, altura: number, dpr?: number): void {
    if (this.destruido || largura <= 0 || altura <= 0) return;

    this.largura = largura;
    this.altura = altura;
    if (dpr && dpr > 0) {
      this.dpr = Math.max(1, Math.min(this.pixelRatioMax, dpr));
    }

    if (this.renderer) {
      this.renderer.setPixelRatio(this.dpr);
      this.renderer.setSize(largura, altura, false);
    }

    this.cenaTryon?.redimensionarCena(largura, altura);
    this.desenhar();
  }

  public async capturarImagem(): Promise<Blob> {
    if (this.destruido) {
      throw new ErroProvador('sem_suporte', 'Renderizador ja foi destruido.');
    }

    this.desenhar();

    return new Promise((resolve, reject) => {
      if (!this.canvas || typeof this.canvas.toBlob !== 'function') {
        reject(new ErroProvador('foto_invalida', 'Canvas nao suporta conversao para Blob.'));
        return;
      }

      this.canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new ErroProvador('foto_invalida', 'Falha ao gerar imagem da captura.'));
          }
        },
        'image/jpeg',
        0.95
      );
    });
  }

  public limparOculos(): void {
    if (!this.modeloAtivo) return;

    if (this.cenaTryon) {
      this.cenaTryon.glassesGroup.remove(this.modeloAtivo.root);
    }

    this.modeloAtivo.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry?.dispose();
      }
    });

    this.modeloAtivo.materiais.forEach((m) => m.dispose());
    this.modeloAtivo.texturas.forEach((t) => t.dispose());
    this.modeloAtivo = null;

    if (this.cenaTryon) {
      this.cenaTryon.glassesGroup.visible = false;
      this.cenaTryon.occluderMesh.visible = false;
      this.cenaTryon.faceOccluderMesh.visible = false;
    }
  }

  public destruir(): void {
    if (this.destruido) return;
    this.destruido = true;

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.fonte = null;

    this.limparOculos();
    this.lensEnvironment?.dispose();
    this.lensEnvironment = null;

    if (this.cenaTryon) {
      this.cenaTryon.destruirCena();
      this.cenaTryon = null;
    }

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
      this.renderer = null;
    }

    if (this.canvasProprio && this.canvas?.parentElement) {
      this.canvas.parentElement.removeChild(this.canvas);
    }
  }
}
