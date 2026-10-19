/**
 * @provotica/tryon - motor/pose.ts
 *
 * Calculo e conversao de pose da cabeca a partir dos pontos e da matriz facial.
 * Funcoes puras, sem DOM e sem Three.js.
 */

import type { PoseCabeca, ResultadoFace } from '../tipos';
import { extrairAncoras, rostoCortado } from './ancoras';
import { escalaInicial } from './escala';

export interface AngulosEuler {
  /** Rotacao no eixo Y (guinada / olhar para os lados) em radianos */
  yaw: number;
  /** Rotacao no eixo X (arfagem / olhar para cima e para baixo) em radianos */
  pitch: number;
  /** Rotacao no eixo Z (rolagem / inclinacao lateral) em radianos */
  roll: number;
}

export type Matriz4x4 = number[] | Float32Array | Float64Array;

/**
 * Converte uma matriz 4x4 column-major (16 elementos, formato MediaPipe/OpenGL)
 * em angulos de Euler (yaw, pitch, roll) na convencao YXZ em radianos.
 */
export function matrizParaEuler(m: Matriz4x4): AngulosEuler {
  if (!m || m.length < 16) {
    return { yaw: 0, pitch: 0, roll: 0 };
  }

  const r00 = m[0];
  const r10 = m[1];
  const r20 = m[2];

  const r11 = m[5];

  const r02 = m[8];
  const r12 = m[9];
  const r22 = m[10];

  // Decomposicao YXZ:
  // r12 = -sin(pitch)
  const clampedR12 = Math.min(Math.max(-r12, -1), 1);
  const pitch = Math.asin(clampedR12);

  let yaw: number;
  let roll: number;

  if (Math.abs(clampedR12) < 0.99999) {
    yaw = Math.atan2(r02, r22);
    roll = Math.atan2(r10, r11);
  } else {
    // Gimbal lock
    yaw = Math.atan2(-r20, r00);
    roll = 0;
  }

  return { yaw, pitch, roll };
}

export const matrixToEuler = matrizParaEuler;

/**
 * Constroi uma matriz 4x4 column-major a partir de angulos de Euler (YXZ) e translacao.
 * Suporta chamada com objeto `{ yaw, pitch, roll }` ou argumentos posicionais `(yaw, pitch, roll)`.
 */
export function eulerParaMatriz(
  eulerOuYaw: AngulosEuler | number,
  pitchOuTranslacao?: number | { x: number; y: number; z: number },
  roll?: number,
  translacao?: { x: number; y: number; z: number }
): number[] {
  let euler: AngulosEuler;
  let t = { x: 0, y: 0, z: 0 };

  if (typeof eulerOuYaw === 'number') {
    euler = { yaw: eulerOuYaw, pitch: (pitchOuTranslacao as number) ?? 0, roll: roll ?? 0 };
    if (translacao) t = translacao;
  } else {
    euler = eulerOuYaw;
    if (pitchOuTranslacao && typeof pitchOuTranslacao === 'object') {
      t = pitchOuTranslacao;
    }
  }

  const { yaw, pitch: p, roll: r } = euler;

  const cY = Math.cos(yaw);
  const sY = Math.sin(yaw);
  const cP = Math.cos(p);
  const sP = Math.sin(p);
  const cR = Math.cos(r);
  const sR = Math.sin(r);

  // Matriz de rotacao R = R_y * R_x * R_z
  const r00 = cY * cR + sY * sP * sR;
  const r01 = -cY * sR + sY * sP * cR;
  const r02 = sY * cP;

  const r10 = cP * sR;
  const r11 = cP * cR;
  const r12 = -sP;

  const r20 = -sY * cR + cY * sP * sR;
  const r21 = sY * sR + cY * sP * cR;
  const r22 = cY * cP;

  return [
    r00, r10, r20, 0,
    r01, r11, r21, 0,
    r02, r12, r22, 0,
    t.x, t.y, t.z, 1,
  ];
}

export const eulerToMatrix = eulerParaMatriz;

/**
 * Converte uma matriz 4x4 column-major em quaternion normalizado [x, y, z, w].
 */
export function matrizParaQuaternion(m: Matriz4x4): [number, number, number, number] {
  if (!m || m.length < 16) {
    return [0, 0, 0, 1];
  }

  const r00 = m[0], r10 = m[1], r20 = m[2];
  const r01 = m[4], r11 = m[5], r21 = m[6];
  const r02 = m[8], r12 = m[9], r22 = m[10];

  const trace = r00 + r11 + r22;
  let x = 0, y = 0, z = 0, w = 1;

  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1.0);
    w = 0.25 / s;
    x = (r21 - r12) * s;
    y = (r02 - r20) * s;
    z = (r10 - r01) * s;
  } else if (r00 > r11 && r00 > r22) {
    const s = 2.0 * Math.sqrt(1.0 + r00 - r11 - r22);
    w = (r21 - r12) / s;
    x = 0.25 * s;
    y = (r01 + r10) / s;
    z = (r02 + r20) / s;
  } else if (r11 > r22) {
    const s = 2.0 * Math.sqrt(1.0 + r11 - r00 - r22);
    w = (r02 - r20) / s;
    x = (r01 + r10) / s;
    y = 0.25 * s;
    z = (r12 + r21) / s;
  } else {
    const s = 2.0 * Math.sqrt(1.0 + r22 - r00 - r11);
    w = (r10 - r01) / s;
    x = (r02 + r20) / s;
    y = (r12 + r21) / s;
    z = 0.25 * s;
  }

  const len = Math.hypot(x, y, z, w) || 1;
  return [x / len, y / len, z / len, w / len];
}

/**
 * Converte angulos de Euler (YXZ) em quaternion normalizado [x, y, z, w].
 * Suporta chamada com objeto `{ yaw, pitch, roll }` ou argumentos posicionais `(yaw, pitch, roll)`.
 */
export function eulerParaQuaternion(
  eulerOuYaw: AngulosEuler | number,
  pitch?: number,
  roll?: number
): [number, number, number, number] {
  let yawVal = 0;
  let pitchVal = 0;
  let rollVal = 0;

  if (typeof eulerOuYaw === 'number') {
    yawVal = eulerOuYaw;
    pitchVal = pitch ?? 0;
    rollVal = roll ?? 0;
  } else {
    yawVal = eulerOuYaw.yaw;
    pitchVal = eulerOuYaw.pitch;
    rollVal = eulerOuYaw.roll;
  }

  const c1 = Math.cos(yawVal / 2);
  const s1 = Math.sin(yawVal / 2);
  const c2 = Math.cos(pitchVal / 2);
  const s2 = Math.sin(pitchVal / 2);
  const c3 = Math.cos(rollVal / 2);
  const s3 = Math.sin(rollVal / 2);

  // Ordem YXZ: q = q_y * q_x * q_z
  const x = c1 * s2 * c3 + s1 * c2 * s3;
  const y = s1 * c2 * c3 - c1 * s2 * s3;
  const z = c1 * c2 * s3 - s1 * s2 * c3;
  const w = c1 * c2 * c3 + s1 * s2 * s3;

  const len = Math.hypot(x, y, z, w) || 1;
  return [x / len, y / len, z / len, w / len];
}

/**
 * Converte um quaternion [x, y, z, w] em matriz 4x4 column-major.
 */
export function quaternionParaMatriz(
  q: [number, number, number, number],
  translacao: [number, number, number] | { x: number; y: number; z: number } = [0, 0, 0]
): number[] {
  const [x, y, z, w] = q;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;

  const tx = Array.isArray(translacao) ? translacao[0] : translacao.x;
  const ty = Array.isArray(translacao) ? translacao[1] : translacao.y;
  const tz = Array.isArray(translacao) ? translacao[2] : translacao.z;

  return [
    1 - (yy + zz), xy + wz, xz - wy, 0,
    xy - wz, 1 - (xx + zz), yz + wx, 0,
    xz + wy, yz - wx, 1 - (xx + yy), 0,
    tx, ty, tz, 1,
  ];
}

/**
 * Converte um quaternion [x, y, z, w] em angulos de Euler (YXZ).
 */
export function quaternionParaEuler(q: [number, number, number, number]): AngulosEuler {
  return matrizParaEuler(quaternionParaMatriz(q));
}

export interface OpcoesMontarPose {
  larguraArmacaoMm?: number;
  dpMm?: number;
  margemCorte?: number;
}

/**
 * Constroi uma PoseCabeca bruta a partir do ResultadoFace retornado pelo detector.
 * Devolve null caso o rosto esteja cortado na borda ou nao contenha marcos suficientes.
 */
export function montarPoseCabeca(
  resultado: ResultadoFace,
  opcoes: OpcoesMontarPose = {}
): PoseCabeca | null {
  if (!resultado || !resultado.pontos || resultado.pontos.length < 478 * 3) {
    return null;
  }

  const { larguraArmacaoMm = 140, dpMm = 63, margemCorte = 0.01 } = opcoes;

  if (rostoCortado(resultado.pontos, margemCorte)) {
    return null;
  }

  const ancoras = extrairAncoras(resultado.pontos, resultado.larguraFrame, resultado.alturaFrame);
  if (!ancoras || ancoras.distanciaOlhosPx <= 0) {
    return null;
  }

  let rotacao: [number, number, number, number];
  let tz = 0;
  let yaw = 0;

  if (resultado.matriz && resultado.matriz.length >= 16) {
    rotacao = matrizParaQuaternion(resultado.matriz);
    const euler = matrizParaEuler(resultado.matriz);
    yaw = euler.yaw;
    if (typeof resultado.matriz[14] === 'number' && Number.isFinite(resultado.matriz[14])) {
      tz = resultado.matriz[14];
    }
  } else {
    const euler: AngulosEuler = { yaw: 0, pitch: 0, roll: -ancoras.inclinacaoRad };
    rotacao = eulerParaQuaternion(euler);
  }

  const escala = escalaInicial(ancoras.distanciaOlhosPx, larguraArmacaoMm, dpMm, yaw);

  return {
    posicao: [ancoras.ponteNariz.x, ancoras.ponteNariz.y, tz],
    rotacao,
    escala: escala.pxPorMm,
    instanteMs: resultado.instanteMs,
  };
}
