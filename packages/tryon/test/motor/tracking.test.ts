import { describe, it, expect, vi } from 'vitest';
import {
  FrameGate,
  CameraFramePump,
  TrackingMetrics,
} from '../../src/motor/tracking';

describe('Controle de tracking e fluxo (packages/tryon/src/motor/tracking.ts)', () => {
  it('FrameGate processa um quadro por vez e ignora o mesmo tempo de video', () => {
    const gate = new FrameGate();

    // Primeiro quadro: liberado
    expect(gate.begin(1000, 1.0)).toBe(true);

    // Segundo chamado enquanto ocupado: rejeitado
    expect(gate.begin(1010, 1.03)).toBe(false);

    // Finaliza o processamento do primeiro quadro
    gate.end(1000, 16);

    // Mesma posicao de video (videoTime = 1.0): rejeitado mesmo apos liberar
    expect(gate.begin(1020, 1.0)).toBe(false);

    // Novo tempo de video antes do intervalo minimo (1000 + 16.6 ms): rejeitado
    expect(gate.begin(1005, 1.04)).toBe(false);

    // Novo tempo de video e tempo decorrido suficiente: liberado
    expect(gate.begin(1040, 1.04)).toBe(true);

    gate.end(1040, 15);
    gate.reset();

    // Apos reset, permite novamente tempo de video anterior
    expect(gate.begin(1100, 1.04)).toBe(true);
  });

  it('CameraFramePump agenda chamadas e cancela no stop sem vazamento', async () => {
    let callbackAgendado: any = null;
    const videoMock = {
      readyState: 4,
      currentTime: 1.0,
      requestVideoFrameCallback: vi.fn((cb) => {
        callbackAgendado = cb;
        return 123;
      }),
      cancelVideoFrameCallback: vi.fn(),
    };

    const detecoes: number[] = [];
    const erros: any[] = [];

    const pump = new CameraFramePump(
      videoMock as any,
      async (inicioMs) => {
        detecoes.push(inicioMs);
      },
      (erro) => erros.push(erro)
    );

    pump.start();
    expect(videoMock.requestVideoFrameCallback).toHaveBeenCalled();
    expect(detecoes.length).toBe(1);

    pump.stop();
    expect(videoMock.cancelVideoFrameCallback).toHaveBeenCalledWith(123);
  });

  it('TrackingMetrics calcula FPS, duracao media e descarta amostras antigas', () => {
    const metrics = new TrackingMetrics();

    // Registra 5 renders e 4 deteccoes
    for (let i = 0; i < 5; i++) {
      const t = 1000 + i * 200;
      metrics.rendered(t);
      if (i < 4) {
        metrics.detected(t, 25, 30);
      }
    }
    metrics.dropped();

    const snap = metrics.snapshot(2000, 'GPU');
    expect(snap.backend).toBe('GPU');
    expect(snap.renderFps).toBeGreaterThan(0);
    expect(snap.detectionFps).toBeGreaterThan(0);
    expect(snap.inferenceMs).toBeCloseTo(25, 1);
    expect(snap.resultAgeMs).toBeCloseTo(30, 1);
    expect(snap.staleResults).toBe(1);
    expect(snap.samples).toBe(4);
  });
});
