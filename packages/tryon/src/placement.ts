import type { FaceAnchors, Frame, Placement } from './contracts.js';
const AVERAGE_IPD_MM = 63;

/** Escala ilustrativa baseada na distância média entre as pupilas. */
export function computePlacement(anchors: FaceAnchors, frame: Frame): Placement {
  const widthMm = frame.frontWidthMm && frame.frontWidthMm > 0
    ? frame.frontWidthMm : frame.widthMm > 0 ? frame.widthMm : 140;
  const widthPx = widthMm * anchors.eyeDistancePx / AVERAGE_IPD_MM;
  const deltaY = (0.5 - frame.anchorY) * widthPx * 0.4;
  return {
    widthPx, rollRad: anchors.rollRad,
    center: {
      x: (anchors.leftEye.x + anchors.rightEye.x) / 2 - Math.sin(anchors.rollRad) * deltaY,
      y: (anchors.leftEye.y + anchors.rightEye.y) / 2 + Math.cos(anchors.rollRad) * deltaY
    }
  };
}
