/**
 * @provotica/tryon - render/camada-cabelo.ts
 *
 * Camada desenhada por cima da armacao que repinta so o cabelo da franja com o
 * pixel do proprio video. Usa a mascara de cabelo (recorte do rosto) e a zona da
 * franja: fora da zona nada e repintado, entao as hastes ao lado do rosto ficam
 * por cima do cabelo, como na vida real.
 * Regras: sem travessao e sem emoji.
 */

import * as THREE from 'three';
import { TAMANHO_MASCARA, type CaixaNorm, type ZonaFranja } from './oclusao-cabelo';

const VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// Coordenadas de imagem: x para a direita e y para baixo (o uv do plano tem y para cima).
const FRAGMENT = `
uniform sampler2D uVideo;
uniform sampler2D uMask;
uniform vec4 uCaixa;
uniform vec4 uZona;
uniform float uVideoSrgb;
varying vec2 vUv;
void main() {
  vec2 img = vec2(vUv.x, 1.0 - vUv.y);
  vec2 c = (img - uCaixa.xy) / uCaixa.zw;
  if (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0) discard;
  float cabelo = texture2D(uMask, c).r;
  float zx = smoothstep(uZona.x - 0.02, uZona.x + 0.02, img.x) * (1.0 - smoothstep(uZona.y - 0.02, uZona.y + 0.02, img.x));
  float zy = smoothstep(uZona.z - 0.02, uZona.z + 0.02, img.y) * (1.0 - smoothstep(uZona.w - 0.03, uZona.w + 0.01, img.y));
  float a = cabelo * zx * zy;
  if (a < 0.02) discard;
  vec4 cor = texture2D(uVideo, vUv);
  if (uVideoSrgb > 0.5) {
    // VideoTexture sobe em sRGB cru no WebGL2: evita duplo gama no colorspace_fragment
    gl_FragColor = vec4(cor.rgb, a);
    return;
  }
  gl_FragColor = vec4(cor.rgb, a);
  #include <colorspace_fragment>
}`;

export class CamadaCabelo {
  public readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  private textura: THREE.DataTexture | null = null;
  private temMascara = false;
  private temZona = false;
  private temVideo = false;

  constructor(geometry: THREE.BufferGeometry) {
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uVideo: { value: null },
        uMask: { value: null },
        uCaixa: { value: new THREE.Vector4(0, 0, 1, 1) },
        uZona: { value: new THREE.Vector4(0, 0, 0, 0) },
        uVideoSrgb: { value: 0 },
      },
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.renderOrder = 50;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** Mesma posicao e escala (inclusive o espelhamento) do plano do video de fundo. */
  public sincronizarComFundo(fundo: THREE.Mesh): void {
    this.mesh.position.copy(fundo.position);
    this.mesh.scale.copy(fundo.scale);
    this.atualizarVisibilidade(fundo.visible);
  }

  public definirVideo(textura: THREE.Texture | null): void {
    this.material.uniforms.uVideo.value = textura;
    const ehVideoSrgb = Boolean(
      textura &&
      (textura as THREE.VideoTexture).isVideoTexture === true &&
      textura.colorSpace === THREE.SRGBColorSpace
    );
    this.material.uniforms.uVideoSrgb.value = ehVideoSrgb ? 1 : 0;
    this.temVideo = !!textura;
    this.atualizarVisibilidade();
  }

  public definirMascara(mascara: Uint8Array | null, caixa: CaixaNorm | null): void {
    if (!mascara || !caixa || mascara.length !== TAMANHO_MASCARA * TAMANHO_MASCARA) {
      this.temMascara = false;
      this.atualizarVisibilidade();
      return;
    }
    if (!this.textura) {
      this.textura = new THREE.DataTexture(
        new Uint8Array(mascara),
        TAMANHO_MASCARA,
        TAMANHO_MASCARA,
        THREE.RedFormat,
        THREE.UnsignedByteType
      );
      this.textura.minFilter = THREE.LinearFilter;
      this.textura.magFilter = THREE.LinearFilter;
      this.textura.unpackAlignment = 1;
      this.material.uniforms.uMask.value = this.textura;
    } else {
      (this.textura.image.data as Uint8Array).set(mascara);
    }
    this.textura.needsUpdate = true;
    (this.material.uniforms.uCaixa.value as THREE.Vector4).set(caixa.x, caixa.y, caixa.w, caixa.h);
    this.temMascara = true;
    this.atualizarVisibilidade();
  }

  public definirZona(zona: ZonaFranja | null): void {
    this.temZona = !!zona;
    if (zona) (this.material.uniforms.uZona.value as THREE.Vector4).set(zona.x0, zona.x1, zona.yTopo, zona.yBase);
    this.atualizarVisibilidade();
  }

  public esconder(): void {
    this.mesh.visible = false;
  }

  private fundoVisivel = true;

  private atualizarVisibilidade(fundoVisivel?: boolean): void {
    if (fundoVisivel !== undefined) this.fundoVisivel = fundoVisivel;
    this.mesh.visible = this.fundoVisivel && this.temVideo && this.temMascara && this.temZona;
  }

  public dispose(): void {
    this.textura?.dispose();
    this.textura = null;
    this.material.dispose();
  }
}
