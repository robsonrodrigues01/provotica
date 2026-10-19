import { describe, it, expect } from 'vitest';
import {
  matrizParaEuler,
  eulerParaMatriz,
  matrizParaQuaternion,
  eulerParaQuaternion,
  quaternionParaMatriz,
  quaternionParaEuler,
  montarPoseCabeca,
} from '../../src/motor/pose';
import type { ResultadoFace } from '../../src/tipos';

describe('Matematica de pose (packages/tryon/src/motor/pose.ts)', () => {
  it('converte matriz identidade para euler nulo e quaternion identidade', () => {
    const identidade = [
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1,
    ];

    const euler = matrizParaEuler(identidade);
    expect(euler.yaw).toBeCloseTo(0, 6);
    expect(euler.pitch).toBeCloseTo(0, 6);
    expect(euler.roll).toBeCloseTo(0, 6);

    const quat = matrizParaQuaternion(identidade);
    expect(quat[0]).toBeCloseTo(0, 6);
    expect(quat[1]).toBeCloseTo(0, 6);
    expect(quat[2]).toBeCloseTo(0, 6);
    expect(quat[3]).toBeCloseTo(1, 6);
  });

  it('calcula rotacoes de 90 graus em cada eixo (X, Y, Z)', () => {
    const rad90 = Math.PI / 2;

    // Eixo X (pitch = 90 graus)
    const eulerX = { yaw: 0, pitch: rad90, roll: 0 };
    const matX = eulerParaMatriz(eulerX);
    const voltaX = matrizParaEuler(matX);
    expect(voltaX.pitch).toBeCloseTo(rad90, 4);

    // Eixo Y (yaw = 90 graus)
    const eulerY = { yaw: rad90, pitch: 0, roll: 0 };
    const matY = eulerParaMatriz(eulerY);
    const voltaY = matrizParaEuler(matY);
    expect(voltaY.yaw).toBeCloseTo(rad90, 4);
    expect(voltaY.pitch).toBeCloseTo(0, 4);

    // Eixo Z (roll = 90 graus)
    const eulerZ = { yaw: 0, pitch: 0, roll: rad90 };
    const matZ = eulerParaMatriz(eulerZ);
    const voltaZ = matrizParaEuler(matZ);
    expect(voltaZ.roll).toBeCloseTo(rad90, 4);
    expect(voltaZ.yaw).toBeCloseTo(0, 4);
  });

  it('faz ida e volta entre euler e matriz com precisao', () => {
    const original = { yaw: 0.35, pitch: -0.22, roll: 0.18 };
    const translacao = { x: 120, y: 250, z: -35 };

    const matriz = eulerParaMatriz(original, translacao);
    const resultado = matrizParaEuler(matriz);

    expect(resultado.yaw).toBeCloseTo(original.yaw, 5);
    expect(resultado.pitch).toBeCloseTo(original.pitch, 5);
    expect(resultado.roll).toBeCloseTo(original.roll, 5);

    expect(matriz[12]).toBe(120);
    expect(matriz[13]).toBe(250);
    expect(matriz[14]).toBe(-35);
  });

  it('faz ida e volta entre euler e quaternion', () => {
    const original = { yaw: 0.25, pitch: -0.15, roll: 0.3 };
    const q = eulerParaQuaternion(original);
    const volta = quaternionParaEuler(q);

    expect(volta.yaw).toBeCloseTo(original.yaw, 4);
    expect(volta.pitch).toBeCloseTo(original.pitch, 4);
    expect(volta.roll).toBeCloseTo(original.roll, 4);
  });

  it('recupera yaw conhecido de rotacao pura em Y', () => {
    const angulo = Math.PI / 3;
    const c = Math.cos(angulo);
    const s = Math.sin(angulo);
    // Matriz de rotacao em Y column-major:
    // r00=c, r10=0, r20=-s
    // r01=0, r11=1, r21=0
    // r02=s, r12=0, r22=c
    const matrix = [
      c, 0, -s, 0,
      0, 1, 0, 0,
      s, 0, c, 0,
      0, 0, -40, 1,
    ];

    const euler = matrizParaEuler(matrix);
    expect(euler.yaw).toBeCloseTo(angulo, 5);
    expect(euler.pitch).toBeCloseTo(0, 5);
    expect(euler.roll).toBeCloseTo(0, 5);
  });

  it('montarPoseCabeca constroi PoseCabeca a partir de ResultadoFace sintetica', () => {
    // 478 marcos faciais normalizados
    const pontos = new Float32Array(478 * 3);
    for (let i = 0; i < 478; i++) {
      pontos[i * 3] = 0.5;
      pontos[i * 3 + 1] = 0.5;
      pontos[i * 3 + 2] = 0.0;
    }

    const setPt = (idx: number, x: number, y: number) => {
      pontos[idx * 3] = x;
      pontos[idx * 3 + 1] = y;
      pontos[idx * 3 + 2] = 0;
    };

    setPt(33, 0.35, 0.45);
    setPt(133, 0.45, 0.45);
    setPt(362, 0.55, 0.45);
    setPt(263, 0.65, 0.45);
    setPt(168, 0.50, 0.50);
    setPt(234, 0.28, 0.50);
    setPt(454, 0.72, 0.50);

    const matriz = new Float32Array([
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, 0, 1, 0,
      0, 0, -38, 1,
    ]);

    const resultado: ResultadoFace = {
      pontos,
      matriz,
      larguraFrame: 640,
      alturaFrame: 480,
      instanteMs: 1500,
      inferenciaMs: 12,
    };

    const pose = montarPoseCabeca(resultado, { larguraArmacaoMm: 140, dpMm: 63 });
    expect(pose).not.toBeNull();
    if (!pose) return;

    expect(pose.posicao[0]).toBeCloseTo(0.5 * 640, 1);
    expect(pose.posicao[1]).toBeCloseTo(0.5 * 480, 1);
    expect(pose.posicao[2]).toBe(-38);
    expect(pose.escala).toBeGreaterThan(0);
    expect(pose.instanteMs).toBe(1500);
  });

  it('montarPoseCabeca descarta rosto cortado na borda', () => {
    const pontos = new Float32Array(478 * 3);
    for (let i = 0; i < 478; i++) {
      pontos[i * 3] = 0.5;
      pontos[i * 3 + 1] = 0.5;
    }
    // Marco 33 na borda extrema esquerda (< 0.01)
    pontos[33 * 3] = 0.005;

    const resultado: ResultadoFace = {
      pontos,
      matriz: null,
      larguraFrame: 640,
      alturaFrame: 480,
      instanteMs: 1000,
      inferenciaMs: 10,
    };

    const pose = montarPoseCabeca(resultado);
    expect(pose).toBeNull();
  });
});
