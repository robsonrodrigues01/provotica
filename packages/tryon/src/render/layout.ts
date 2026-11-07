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

export interface DimensoesOclusor {
  radiusX: number;
  radiusY: number;
  radiusZ: number;
  offsetZ: number;
  offsetY: number;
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
