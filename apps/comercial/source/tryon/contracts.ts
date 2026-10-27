export interface Frame {
  code: string;
  name: string;
  widthMm: number;
  frontWidthMm?: number;
  anchorY: number;
}
export interface Point { x: number; y: number; }
export interface FaceAnchors {
  leftEye: Point;
  rightEye: Point;
  noseBridge: Point;
  eyeDistancePx: number;
  rollRad: number;
}
export interface Placement { center: Point; widthPx: number; rollRad: number; }
