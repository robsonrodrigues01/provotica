import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { criarDetector } from '../../src/deteccao/detector';
import { ErroProvador } from '../../src/tipos';

class WorkerFalso {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((err: any) => void) | null = null;
  mensagensRecebidas: Array<{ data: any; transfer?: any[] }> = [];
  terminado = 0;

  postMessage(data: any, transfer?: any[]) {
    this.mensagensRecebidas.push({ data, transfer });
  }

  terminate() {
    this.terminado++;
  }

  simularMensagem(data: any) {
    if (this.onmessage) {
      this.onmessage({ data } as MessageEvent);
    }
  }

  simularErro(err: any) {
    if (this.onerror) {
      this.onerror(err);
    }
  }
}

describe('detector.ts - Protocolo do detector com Worker dedicado e fallbacks', () => {
  const originalCreateImageBitmap = globalThis.createImageBitmap;

  beforeEach(() => {
    globalThis.createImageBitmap = vi.fn().mockImplementation(async (source) => ({
      width: (source as any).width || 640,
      height: (source as any).height || 480,
      close: vi.fn(),
    }));
  });

  afterEach(() => {
    globalThis.createImageBitmap = originalCreateImageBitmap;
  });

  it('inicializa via Worker e confirma ready com backend GPU', async () => {
    const workerFalso = new WorkerFalso();

    const detectorPromessa = criarDetector({
      fabricarWorker: () => workerFalso as unknown as Worker,
    });

    expect(workerFalso.mensagensRecebidas.length).toBe(1);
    expect(workerFalso.mensagensRecebidas[0].data.type).toBe('init');

    workerFalso.simularMensagem({ type: 'ready', delegado: 'GPU' });

    const detector = await detectorPromessa;
    expect(detector.info()).toEqual({
      backend: 'GPU',
      delegado: 'GPU',
      emWorker: true,
    });

    detector.destruir();
  });

  it('queda GPU para CPU refletida corretamente nas informacoes do detector', async () => {
    const workerFalso = new WorkerFalso();

    const detectorPromessa = criarDetector({
      delegado: 'auto',
      fabricarWorker: () => workerFalso as unknown as Worker,
    });

    workerFalso.simularMensagem({ type: 'ready', delegado: 'CPU' });

    const detector = await detectorPromessa;
    expect(detector.info().backend).toBe('CPU');
    expect(detector.info().emWorker).toBe(true);

    detector.destruir();
  });

  it('transforma erro de inicializacao do modelo no Worker em modelo_rastreio_falhou', async () => {
    const workerFalso = new WorkerFalso();

    const detectorPromessa = criarDetector({
      fabricarWorker: () => workerFalso as unknown as Worker,
      desabilitarWorker: false,
    });

    workerFalso.simularMensagem({
      type: 'error',
      codigo: 'modelo_rastreio_falhou',
      mensagem: 'Falha ao baixar face_landmarker.task',
    });

    await expect(detectorPromessa).rejects.toThrowError(ErroProvador);

    try {
      await detectorPromessa;
    } catch (err) {
      expect((err as ErroProvador).codigo).toBe('modelo_rastreio_falhou');
      expect((err as ErroProvador).mensagem).toMatch(/preparar o rastreio/i);
    }
  });

  it('destruir e rigorosamente idempotente', async () => {
    const workerFalso = new WorkerFalso();

    const detectorPromessa = criarDetector({
      fabricarWorker: () => workerFalso as unknown as Worker,
    });
    workerFalso.simularMensagem({ type: 'ready', delegado: 'CPU' });
    const detector = await detectorPromessa;

    expect(workerFalso.terminado).toBe(0);

    // Primeira chamada
    detector.destruir();
    expect(workerFalso.terminado).toBe(1);

    // Chamadas subsequentes nao devem falhar nem duplicar terminate
    expect(() => detector.destruir()).not.toThrow();
    expect(() => detector.destruir()).not.toThrow();
    expect(workerFalso.terminado).toBe(1);
  });

  it('executa detectarVideo via transferencia de ImageBitmap e retorna ResultadoFace', async () => {
    const workerFalso = new WorkerFalso();

    const detectorPromessa = criarDetector({
      fabricarWorker: () => workerFalso as unknown as Worker,
    });
    workerFalso.simularMensagem({ type: 'ready', delegado: 'GPU' });
    const detector = await detectorPromessa;

    const mockBitmap = {
      width: 640,
      height: 480,
      close: vi.fn(),
    } as unknown as ImageBitmap;

    const promessaDeteccao = detector.detectarVideo(mockBitmap, 12345);
    await new Promise((r) => setTimeout(r, 10)); // Permite resolucao da microtask de captura

    const msgVideo = workerFalso.mensagensRecebidas.find((m) => m.data.type === 'video');
    expect(msgVideo).toBeDefined();
    expect(msgVideo?.data.id).toBe(1);
    expect(msgVideo?.data.instanteMs).toBe(12345);

    const pontosFalsos = new Float32Array(478 * 3).fill(0.5);
    const matrizFalsa = new Float32Array(16).fill(1.0);

    workerFalso.simularMensagem({
      type: 'result',
      id: 1,
      temRosto: true,
      pontos: pontosFalsos,
      matriz: matrizFalsa,
      larguraFrame: 640,
      alturaFrame: 480,
      instanteMs: 12345,
      inferenciaMs: 12.5,
    });

    const resultado = await promessaDeteccao;
    expect(resultado).not.toBeNull();
    expect(resultado?.pontos.length).toBe(478 * 3);
    expect(resultado?.matriz?.length).toBe(16);
    expect(resultado?.larguraFrame).toBe(640);
    expect(resultado?.alturaFrame).toBe(480);
    expect(resultado?.instanteMs).toBe(12345);
    expect(resultado?.inferenciaMs).toBe(12.5);

    detector.destruir();
  });

  it('retorna null quando nenhum rosto for detectado no quadro', async () => {
    const workerFalso = new WorkerFalso();

    const detectorPromessa = criarDetector({
      fabricarWorker: () => workerFalso as unknown as Worker,
    });
    workerFalso.simularMensagem({ type: 'ready', delegado: 'GPU' });
    const detector = await detectorPromessa;

    const mockBitmap = {
      width: 640,
      height: 480,
      close: vi.fn(),
    } as unknown as ImageBitmap;

    const promessaDeteccao = detector.detectarVideo(mockBitmap, 500);
    await new Promise((r) => setTimeout(r, 10));

    const msgVideo = workerFalso.mensagensRecebidas.find((m) => m.data.type === 'video');
    expect(msgVideo).toBeDefined();

    workerFalso.simularMensagem({
      type: 'result',
      id: msgVideo?.data.id,
      temRosto: false,
      larguraFrame: 640,
      alturaFrame: 480,
      instanteMs: 500,
      inferenciaMs: 8.0,
    });

    const resultado = await promessaDeteccao;
    expect(resultado).toBeNull();

    detector.destruir();
  });

  it('executa detectarImagem enviando copia do bitmap e retornando ResultadoFace', async () => {
    const workerFalso = new WorkerFalso();

    const detectorPromessa = criarDetector({
      fabricarWorker: () => workerFalso as unknown as Worker,
    });
    workerFalso.simularMensagem({ type: 'ready', delegado: 'GPU' });
    const detector = await detectorPromessa;

    const mockBitmapFoto = {
      width: 1024,
      height: 768,
      close: vi.fn(),
    } as unknown as ImageBitmap;

    const promessaDeteccao = detector.detectarImagem(mockBitmapFoto);
    await new Promise((r) => setTimeout(r, 10));

    const msgImagem = workerFalso.mensagensRecebidas.find((m) => m.data.type === 'imagem');
    expect(msgImagem).toBeDefined();

    const pontosFalsos = new Float32Array(478 * 3);
    pontosFalsos[0] = 0.5;
    const matrizFalsa = new Float32Array(16);

    workerFalso.simularMensagem({
      type: 'result',
      id: msgImagem?.data.id,
      temRosto: true,
      pontos: pontosFalsos,
      matriz: matrizFalsa,
      larguraFrame: 1024,
      alturaFrame: 768,
      instanteMs: 2000,
      inferenciaMs: 25.0,
    });

    const resultado = await promessaDeteccao;
    expect(resultado).not.toBeNull();
    expect(resultado?.pontos[0]).toBe(0.5);
    expect(resultado?.larguraFrame).toBe(1024);
    expect(resultado?.alturaFrame).toBe(768);

    detector.destruir();
  });
});
