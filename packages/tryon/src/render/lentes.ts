/**
 * @provotica/tryon - render/lentes.ts
 *
 * Materiais fisicos de lentes, mapa de ambiente procedural e reflexos dinamicos.
 * Regras: sem travessao e sem emoji.
 */

import * as THREE from 'three';

export const LENS_OPACITY = 0.9;
export const SUN_LENS_OPACITY = 0.9;

/**
 * Ambiente sintetico fixo: luz ampla e paineis luminosos sem fotos externas.
 */
export function reflectionEnvironmentData(width = 128, height = 64): Float32Array {
  const data = new Float32Array(width * height * 4);
  const panel = (u: number, v: number, cx: number, cy: number, rx: number, ry: number) => {
    const dx = Math.min(Math.abs(u - cx), 1 - Math.abs(u - cx));
    return Math.exp(-Math.pow(dx / rx, 8) - Math.pow((v - cy) / ry, 8));
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = x / width;
      const v = y / height;
      const i = (y * width + x) * 4;

      const ceiling = Math.max(0, 1 - v) * 0.18;
      const windowLight = panel(u, v, 0.68, 0.38, 0.035, 0.12) * 3.5;
      const softbox = panel(u, v, 0.82, 0.42, 0.025, 0.09) * 1.6;

      data[i] = 0.06 + ceiling + windowLight * 0.91 + softbox;
      data[i + 1] = 0.07 + ceiling + windowLight * 0.96 + softbox * 0.96;
      data[i + 2] = 0.09 + ceiling + windowLight + softbox * 0.90;
      data[i + 3] = 1;
    }
  }

  return data;
}

/**
 * Gera mapa de reflexo equirretangular para o renderizador Three.js.
 */
export function createLensEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const texture = new THREE.DataTexture(
    reflectionEnvironmentData(),
    128,
    64,
    THREE.RGBAFormat,
    THREE.FloatType
  );
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.needsUpdate = true;

  const generator = new THREE.PMREMGenerator(renderer);
  try {
    return generator.fromEquirectangular(texture);
  } finally {
    generator.dispose();
    texture.dispose();
  }
}

/**
 * A peca e lente? Vale "lens" (nome da peca, do pai ou do material) ou nome comecando por "Lente"/"Lens".
 * Portado de lensMaterial.ts da Otica Sao Jose para nao transformar marcas ou aros em vidro.
 */
export function isLensMesh(meshName: string, parentName?: string, materialName?: string): boolean {
  if (meshName === 'lens' || parentName === 'lens' || materialName === 'lens') return true;
  return /^\s*(lentes?|lens(es)?)(?![a-z])/i.test(meshName);
}

/**
 * Lente escura sem textura (baseColorFactor escuro): preserva a cor e opacidade do GLB.
 */
export function tintedLens(old?: {
  color?: THREE.Color;
  opacity?: number;
  transparent?: boolean;
}): { color: THREE.Color; opacity: number } | null {
  const c = old?.color;
  if (!c) return null;
  const luminance = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  if (luminance >= 0.4) return null;
  const own = old?.transparent && typeof old.opacity === 'number' ? old.opacity : 0.82;
  return { color: c.clone(), opacity: Math.max(0.35, Math.min(0.9, own)) };
}

/**
 * Transparencia de pecas que nao sao lente (plaquetas de silicone, marcas impressas, recorte MASK).
 * Portado de lensMaterial.ts da Otica Sao Jose.
 */
export function partTransparency(old?: {
  transparent?: boolean;
  opacity?: number;
  alphaTest?: number;
  transmission?: number;
}): { transparent: boolean; opacity: number; alphaTest: number; depthWrite: boolean } {
  const alphaTest = typeof old?.alphaTest === 'number' ? old.alphaTest : 0;
  const transmission = typeof old?.transmission === 'number' ? old.transmission : 0;
  if (transmission > 0.05) {
    return {
      transparent: true,
      opacity: Math.max(0.25, Math.min(0.6, 1 - transmission * 0.7)),
      alphaTest,
      depthWrite: false,
    };
  }
  if (old?.transparent) {
    return {
      transparent: true,
      opacity: typeof old.opacity === 'number' ? old.opacity : 1,
      alphaTest,
      depthWrite: false,
    };
  }
  return { transparent: false, opacity: 1, alphaTest, depthWrite: true };
}

/**
 * Cria material fisico de vidro translucido para as lentes.
 */
export function createGlassMaterial(
  environment: THREE.Texture | null,
  opacity = 0.15,
  color: THREE.ColorRepresentation = 0xf4f8fc,
  map: THREE.Texture | null = null
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    map,
    metalness: 0,
    roughness: 0.065,
    ior: 1.5,
    specularIntensity: 1,
    envMap: environment,
    envMapIntensity: 0.65,
    transmission: 0,
    transparent: true,
    opacity: Math.max(0, Math.min(1, opacity)),
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
}

export interface EstadoGlint {
  yaw: number;
  pitch: number;
  roll: number;
}

/**
 * Calcula o deslocamento do reflexo conforme a pose da cabeca em radianos.
 */
export function glintForPose({ yaw, pitch, roll }: EstadoGlint): {
  shiftX: number;
  shiftY: number;
  strength: number;
} {
  const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
  return {
    shiftX: clamp(-yaw * 0.5 + roll * 0.25, -1.2, 1.2),
    shiftY: clamp(pitch * 0.4, -0.6, 0.6),
    strength: 0.35 + 0.35 * Math.min(1, Math.abs(yaw) / 0.7),
  };
}

let texturaEnvGlint: THREE.CanvasTexture | null = null;

function obterTexturaEnvGlint(): THREE.CanvasTexture {
  if (texturaEnvGlint) return texturaEnvGlint;

  const size = 256;
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (!canvas) {
    const dummy = new THREE.CanvasTexture(null as any);
    return dummy;
  }

  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const sky = ctx.createLinearGradient(0, 0, 0, size);
    sky.addColorStop(0, 'rgba(255,255,255,0.20)');
    sky.addColorStop(0.42, 'rgba(196,220,248,0.10)');
    sky.addColorStop(0.55, 'rgba(24,34,46,0.05)');
    sky.addColorStop(1, 'rgba(48,38,30,0.12)');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, size, size);

    const blob = (cx: number, cy: number, rx: number, ry: number, angle: number, alpha: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.scale(rx, ry);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, `rgba(255,255,255,${alpha})`);
      g.addColorStop(0.45, `rgba(255,255,255,${alpha * 0.55})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    blob(150, 80, 46, 96, 0.55, 0.5);
    blob(205, 105, 18, 70, 0.55, 0.35);
    blob(55, 110, 18, 60, 0.55, 0.22);
    blob(108, 85, 3.5, 85, 0.55, 0.75);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.MirroredRepeatWrapping;
  tex.wrapT = THREE.MirroredRepeatWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  texturaEnvGlint = tex;
  return tex;
}

const VERTEX_GLINT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAGMENT_GLINT = `
uniform sampler2D uMask;
uniform sampler2D uEnv;
uniform vec2 uMaskRepeat;
uniform vec2 uMaskOffset;
uniform vec2 uShift;
uniform float uStrength;
varying vec2 vUv;
void main() {
  float m = texture2D(uMask, vUv * uMaskRepeat + uMaskOffset).a;
  if (m < 0.01) discard;
  vec4 env = texture2D(uEnv, vUv * vec2(0.85, 1.0) + uShift);
  gl_FragColor = vec4(env.rgb, env.a * m * uStrength);
  #include <colorspace_fragment>
}`;

export class LensGlint {
  public readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  private maskTexture: THREE.CanvasTexture | null = null;

  constructor(geometry: THREE.BufferGeometry) {
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_GLINT,
      fragmentShader: FRAGMENT_GLINT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uMask: { value: null },
        uEnv: { value: null },
        uMaskRepeat: { value: new THREE.Vector2(1, 1) },
        uMaskOffset: { value: new THREE.Vector2(0, 0) },
        uShift: { value: new THREE.Vector2(0, 0) },
        uStrength: { value: 0.6 },
      },
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.position.z = 0.4;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
  }

  public setMask(mask: HTMLCanvasElement | null, repeat: THREE.Vector2, offset: THREE.Vector2): void {
    this.maskTexture?.dispose();
    this.maskTexture = null;
    if (!mask) {
      this.mesh.visible = false;
      return;
    }
    const tex = new THREE.CanvasTexture(mask);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    this.maskTexture = tex;
    const u = this.material.uniforms;
    u.uMask.value = tex;
    u.uEnv.value = obterTexturaEnvGlint();
    (u.uMaskRepeat.value as THREE.Vector2).copy(repeat);
    (u.uMaskOffset.value as THREE.Vector2).copy(offset);
    this.mesh.visible = true;
  }

  public clear(): void {
    this.setMask(null, new THREE.Vector2(1, 1), new THREE.Vector2(0, 0));
  }

  public update(pose: EstadoGlint): void {
    const g = glintForPose(pose);
    const u = this.material.uniforms;
    (u.uShift.value as THREE.Vector2).set(g.shiftX, g.shiftY);
    u.uStrength.value = g.strength;
  }

  public dispose(): void {
    this.maskTexture?.dispose();
    this.maskTexture = null;
    this.material.dispose();
  }
}
