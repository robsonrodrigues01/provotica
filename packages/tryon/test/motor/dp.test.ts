import { describe, it, expect } from 'vitest';
import {
  CalibracaoDP,
  CalibrationSession,
  avaliarQualidade,
  assessCapture,
  DIAMETRO_IRIS_REFERENCIA_MM,
  DURACAO_CALIBRACAO_MS,
} from '../../src/motor/dp';
import { eulerParaMatriz } from '../../src/motor/pose';

function gerarCapturaSintetica(pd = 63, angles = { yaw: 0, pitch: 0, roll: 0 }) {
  const face = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  const put = (i: number, x: number, y: number) => {
    face[i] = { x, y, z: 0 };
  };

  const pontos = [
    [33, 0.35, 0.45],
    [133, 0.45, 0.45],
    [362, 0.55, 0.45],
    [263, 0.65, 0.45],
    [159, 0.40, 0.43],
    [145, 0.40, 0.47],
    [386, 0.60, 0.43],
    [374, 0.60, 0.47],
    [168, 0.50, 0.50],
    [10, 0.50, 0.15],
    [152, 0.50, 0.82],
    [234, 0.28, 0.50],
    [454, 0.72, 0.50],
  ] as const;

  for (const [i, x, y] of pontos) {
    put(i, x, y);
  }

  // Raio da iris normalizado proporcional a referencia de 11.7 mm
  const raioIris = (0.2 * DIAMETRO_IRIS_REFERENCIA_MM) / pd / 2;
  put(468, 0.40, 0.45);
  put(469, 0.40 + raioIris, 0.45);
  put(471, 0.40 - raioIris, 0.45);

  put(473, 0.60, 0.45);
  put(474, 0.60 + raioIris, 0.45);
  put(476, 0.60 - raioIris, 0.45);

  return {
    faceLandmarks: [face],
    facialTransformationMatrixes: [
      {
        data: eulerParaMatriz(angles, { x: 0, y: 0, z: -40 }),
        rows: 4,
        columns: 4,
      },
    ],
    faceBlendshapes: [],
  };
}

describe('Calibracao de DP pela iris (packages/tryon/src/motor/dp.ts)', () => {
  it('estima DP sintetica da iris com precisao dentro de 1 mm', () => {
    for (const dpAlvo of [58, 63, 68]) {
      const captura = gerarCapturaSintetica(dpAlvo);
      const q = avaliarQualidade(captura, 640, 480, 120);

      expect(q.boa).toBe(true);
      expect(q.dpEstimada).not.toBeNull();
      expect(Math.abs(q.dpEstimada! - dpAlvo)).toBeLessThan(1.0);
    }
  });

  it('sessao de 3000 ms com amostras sinteticas estaveis conclui com DP esperada', () => {
    const sessao = new CalibracaoDP();
    const captura = gerarCapturaSintetica(64);
    const q = avaliarQualidade(captura, 640, 480, 120);

    // Alimenta quadros ao longo de 3000 ms (100 ms entre quadros)
    for (let at = 1000; at <= 4000; at += 100) {
      sessao.atualizar(q, at);
    }

    expect(sessao.pronto).toBe(true);
    expect(sessao.estavelConcluido).toBe(true);
    expect(sessao.segundosRestantes).toBe(0);
    expect(sessao.estimativa).toBe(64);

    const res = sessao.obterResultado();
    expect(res.dpMm).toBe(64);
    expect(res.confianca).toBeGreaterThanOrEqual(0.8);
    expect(res.amostras).toBeGreaterThanOrEqual(20);
  });

  it('amostras de ma qualidade (olhos fechados ou rosto virado) sao descartadas', () => {
    // 1. Rosto com rotacao excessiva (> 12 graus)
    const rostoInclinado = gerarCapturaSintetica(63, { yaw: 0.35, pitch: 0, roll: 0 });
    const qInclinada = avaliarQualidade(rostoInclinado, 640, 480, 120);
    expect(qInclinada.boa).toBe(false);
    expect(qInclinada.frontal).toBe(false);

    // 2. Olhos fechados (distancia entre palpebras zero)
    const olhosFechados = gerarCapturaSintetica(63);
    olhosFechados.faceLandmarks[0][159].y = 0.45;
    olhosFechados.faceLandmarks[0][145].y = 0.45;
    const qFechados = avaliarQualidade(olhosFechados, 640, 480, 120);
    expect(qFechados.boa).toBe(false);
    expect(qFechados.olhos).toBe(false);

    // 3. Sessao descarta amostras ruins e reinicia contagem
    const sessao = new CalibracaoDP();
    const qBoa = avaliarQualidade(gerarCapturaSintetica(63), 640, 480, 120);

    for (let at = 1000; at <= 2500; at += 100) {
      sessao.atualizar(qBoa, at);
    }
    expect(sessao.segundosRestantes).toBeLessThan(3);

    // Injeta amostra ruim
    sessao.atualizar(qFechados, 2600);
    expect(sessao.tempoDecorridoMs).toBe(0);
    expect(sessao.segundosRestantes).toBe(3);
    expect(sessao.pronto).toBe(false);
  });

  it('menos de N amostras boas devolve confianca baixa', () => {
    const sessao = new CalibracaoDP();
    const captura = gerarCapturaSintetica(63);
    const q = avaliarQualidade(captura, 640, 480, 120);

    // Apenas 4 amostras coletadas
    for (let at = 1000; at <= 1300; at += 100) {
      sessao.atualizar(q, at);
    }

    const res = sessao.obterResultado();
    expect(res.amostras).toBe(4);
    expect(res.confianca).toBeLessThanOrEqual(0.3);
  });
});
