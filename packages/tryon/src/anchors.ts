import type { FaceAnchors, Point } from './contracts.js';
export interface NormalizedLandmark { x: number; y: number; z?: number; }

/** Centros dos olhos e inclinação da linha dos olhos em pixels da imagem. */
export function extractFaceAnchors(
  landmarks: NormalizedLandmark[], imageWidth: number, imageHeight: number
): FaceAnchors | null {
  if (![33,133,362,263,168].every(index => landmarks[index])) return null;
  const midpoint = (a: number, b: number): Point => ({
    x: (landmarks[a].x + landmarks[b].x) * imageWidth / 2,
    y: (landmarks[a].y + landmarks[b].y) * imageHeight / 2
  });
  const eyeA = midpoint(33,133), eyeB = midpoint(362,263);
  const [leftEye, rightEye] = eyeA.x <= eyeB.x ? [eyeA,eyeB] : [eyeB,eyeA];
  const dx = rightEye.x - leftEye.x, dy = rightEye.y - leftEye.y;
  return {
    leftEye, rightEye,
    noseBridge: {x: landmarks[168].x * imageWidth, y: landmarks[168].y * imageHeight},
    eyeDistancePx: Math.hypot(dx,dy), rollRad: Math.atan2(dy,dx)
  };
}
