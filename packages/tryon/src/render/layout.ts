/**
 * @provotica/tryon - render/layout.ts
 *
 * Funcoes puras para calculo de geometria, dimensoes e posicionamento
 * da armacao 3D e do oclusor.
 * Regras: sem travessao e sem emoji.
 */

export const FRONT_PLANE_Z = 8;
export const FRAME_LOWER_MM = 2;
export const EAR_REST_Y_MM = -2;
export const EAR_REST_Z_MM = -105;
export const FRONT_WRAP_MM = 9;
export const TEMPLE_OVERLAP_MM = 6;

export interface DimensoesOclusor {
  radiusX: number;
  radiusY: number;
  radiusZ: number;
  offsetZ: number;
  offsetY: number;
}

export interface GeometriaArmacaoSpec {
  frontWidthMm: number;
  templeLengthMm: number;
  anchorY?: number;
  frontImageAspect?: number;
  sideImageAspect?: number;
}

export interface LayoutArmacao3D {
  frontWidth: number;
  frontHeight: number;
  templeLength: number;
  templeHeight: number;
  leftTemplePosition: { x: number; y: number; z: number };
  rightTemplePosition: { x: number; y: number; z: number };
  templeCenterZ: number;
}

/**
 * Converte marcos normalizados ou lista de pontos para a coordenada em pixels da ponte nasal (indice 168).
 */
export function posicaoDaPonte(
  marcos: Float32Array | number[] | Array<{ x: number; y: number; z?: number }>,
  largura: number,
  altura: number
): { x: number; y: number; z: number } | null {
  if (!marcos || largura <= 0 || altura <= 0) return null;
  const indice = 168;

  if (marcos instanceof Float32Array || (Array.isArray(marcos) && typeof marcos[0] === 'number')) {
    const numeros = marcos as ArrayLike<number>;
    const i = indice * 3;
    if (i + 1 >= numeros.length) return null;
    const x = numeros[i] * largura;
    const y = numeros[i + 1] * altura;
    const z = (numeros[i + 2] ?? 0) * largura;
    return { x, y, z };
  }

  const obj = (marcos as Array<{ x: number; y: number; z?: number }>)[indice];
  if (!obj || !Number.isFinite(obj.x) || !Number.isFinite(obj.y)) return null;
  return {
    x: obj.x * largura,
    y: obj.y * altura,
    z: (obj.z ?? 0) * largura,
  };
}

/**
 * Extrai o angulo de roll (inclinacao lateral) em radianos a partir de um quaternion [x, y, z, w].
 */
export function rotacaoDeRoll(
  q: [number, number, number, number] | { x: number; y: number; z: number; w: number }
): number {
  const x = Array.isArray(q) ? q[0] : q.x;
  const y = Array.isArray(q) ? q[1] : q.y;
  const z = Array.isArray(q) ? q[2] : q.z;
  const w = Array.isArray(q) ? q[3] : q.w;

  // Angulo de rotacao em torno do eixo Z (roll) na convencao YXZ
  const sinr_cosp = 2 * (w * z + x * y);
  const cosr_cosp = 1 - 2 * (y * y + z * z);
  return Math.atan2(sinr_cosp, cosr_cosp);
}

/**
 * Recuo em mm da frente da armacao em x normalizado de -0.5 a 0.5.
 * O centro permanece plano e as extremidades curvam para tras para encontrar as hastes.
 */
export function frontWrapZ(xNorm: number, wrapMm: number = FRONT_WRAP_MM): number {
  const t = Math.min(1, Math.max(0, (Math.abs(xNorm) - 0.28) / 0.22));
  if (t === 0) return 0;
  return -wrapMm * t * t;
}

/**
 * A haste do lado de tras da cabeca fica ocluida conforme o giro lateral (yaw).
 * Retorna a opacidade (0 a 1).
 */
export function farTempleOpacity(side: -1 | 1, yaw: number): number {
  const turnedAway = side * yaw;
  if (turnedAway <= 0.04) return 1;
  return Math.max(0, 1 - (turnedAway - 0.04) / 0.1);
}

/**
 * Ponto da linha central da haste: reta da dobradica ate a orelha.
 */
export function templePoint(
  t: number,
  side: -1 | 1,
  lengthMm: number,
  dropMm: number = 0,
  earDepthMm: number = lengthMm
): { x: number; y: number; z: number } {
  const clearance = 3 * Math.min(t / 0.18, 1);
  const zRaw = -t * lengthMm;
  const z = zRaw === 0 ? 0 : zRaw;
  const u = earDepthMm > 0 ? -z / earDepthMm : 0;
  const yRaw = -dropMm * u;
  const y = yRaw === 0 ? 0 : yRaw;
  const x = side * clearance;
  return { x: x === 0 ? 0 : x, y, z };
}


/**
 * Comprimento visivel da haste em mm conforme o giro (yaw) da cabeca.
 */
export function templeVisibleMm(yaw: number): number {
  const t = Math.min(1, Math.max(0, (Math.abs(yaw) - 0.08) / 0.37));
  const e = t * t * (3 - 2 * t);
  return 22 + 230 * e;
}

/**
 * Dimensoes do elipsoide oclusor em pixels a partir da distancia entre os olhos.
 */
export function calculateOccluderDimensions(
  eyeDistancePx: number,
  faceWidthPx?: number
): DimensoesOclusor {
  const baseEyeDist = eyeDistancePx > 0 ? eyeDistancePx : (faceWidthPx ? faceWidthPx / 2.2 : 63);

  const radiusX = faceWidthPx ? faceWidthPx * 0.52 : baseEyeDist * 1.144;
  const radiusY = baseEyeDist * 1.4;
  const radiusZ = baseEyeDist * 1.2;

  const offsetZ = -radiusZ * 1.05;
  const offsetY = -baseEyeDist * 0.15;

  return {
    radiusX,
    radiusY,
    radiusZ,
    offsetZ,
    offsetY,
  };
}

/**
 * Layout 3D para tres pecas da armacao em pixels.
 */
export function calculateGlasses3DLayout(
  spec: GeometriaArmacaoSpec,
  pxPerMm: number
): LayoutArmacao3D {
  const frontAspect = spec.frontImageAspect ?? 0.35;
  const sideAspect = spec.sideImageAspect ?? 0.15;

  const frontWidth = spec.frontWidthMm * pxPerMm;
  const frontHeight = frontWidth * frontAspect;
  const templeLength = spec.templeLengthMm * pxPerMm;
  const templeHeight = templeLength * sideAspect;

  const halfWidth = frontWidth / 2;

  return {
    frontWidth,
    frontHeight,
    templeLength,
    templeHeight,
    leftTemplePosition: {
      x: -halfWidth,
      y: 0,
      z: 0,
    },
    rightTemplePosition: {
      x: halfWidth,
      y: 0,
      z: 0,
    },
    templeCenterZ: -templeLength / 2,
  };
}

/**
 * Determina se a armacao deve ser ocultada caso a pose seja antiga.
 */
export function shouldHideGlasses(
  lastPoseTimestampMs: number,
  currentTimestampMs: number,
  maxDelayMs: number = 300
): boolean {
  if (lastPoseTimestampMs <= 0) return true;
  return currentTimestampMs - lastPoseTimestampMs > maxDelayMs;
}
