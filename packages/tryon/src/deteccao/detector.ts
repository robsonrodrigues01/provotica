/**
 * Modulo de inicializacao e orquestracao do detector facial MediaPipe Face Landmarker.
 * Suporta execucao em Web Worker dedicado ou fallback para a thread principal.
 * Retorna dados estritamente numericos (pontos Float32Array 478*3 e matriz 4x4).
 */

import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { ErroProvador, type ResultadoFace } from '../tipos';

export interface OpcoesDetector {
  /** Caminho do arquivo do modelo .task (padrao: /tryon/face_landmarker.task) */
  urlModelo?: string;
  /** Caminho da pasta contendo os binarios WASM (padrao: /tryon/wasm) */
  urlWasm?: string;
  /** Delegado de execucao: GPU (WebGL), CPU ou selecao automatica */
  delegado?: 'GPU' | 'CPU' | 'auto';
  /** Fabrica customizada de Worker para injecao em testes ou bundles customizados */
  fabricarWorker?: () => Worker;
  /** Forca execucao direta na thread principal sem Web Worker */
  desabilitarWorker?: boolean;
}

export interface DetectorInfo {
  backend: 'GPU' | 'CPU';
  delegado: 'GPU' | 'CPU';
  emWorker: boolean;
}

export interface Detector {
  detectarVideo(
    video: HTMLVideoElement | CanvasImageSource,
    instanteMs?: number
  ): Promise<ResultadoFace | null>;
  detectarImagem(bitmap: ImageBitmap): Promise<ResultadoFace | null>;
  info(): DetectorInfo;
  destruir(): void;
}

class CapturadorQuadros {
  private canvas: OffscreenCanvas | HTMLCanvasElement | null = null;

  congelar(fonte: HTMLVideoElement | CanvasImageSource): {
    largura: number;
    altura: number;
    canvas: OffscreenCanvas | HTMLCanvasElement;
  } {
    const video = fonte as HTMLVideoElement;
    const largura = video.videoWidth || (fonte as HTMLCanvasElement).width || 640;
    const altura = video.videoHeight || (fonte as HTMLCanvasElement).height || 480;

    const ratio = Math.min(1, 640 / Math.max(largura, altura));
    const targetWidth = Math.max(1, Math.round(largura * ratio));
    const targetHeight = Math.max(1, Math.round(altura * ratio));

    if (!this.canvas) {
      this.canvas =
        typeof OffscreenCanvas !== 'undefined'
          ? new OffscreenCanvas(targetWidth, targetHeight)
          : document.createElement('canvas');
    }

    if (this.canvas.width !== targetWidth) this.canvas.width = targetWidth;
    if (this.canvas.height !== targetHeight) this.canvas.height = targetHeight;

    const ctx = this.canvas.getContext('2d') as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;

    if (!ctx) {
      throw new Error('Contexto 2D para captura nao disponivel');
    }

    ctx.drawImage(fonte, 0, 0, targetWidth, targetHeight);
    return { largura: targetWidth, altura: targetHeight, canvas: this.canvas };
  }

  async criarBitmap(canvas: OffscreenCanvas | HTMLCanvasElement): Promise<ImageBitmap> {
    if ('transferToImageBitmap' in canvas && typeof (canvas as OffscreenCanvas).transferToImageBitmap === 'function') {
      return (canvas as OffscreenCanvas).transferToImageBitmap();
    }
    return await createImageBitmap(canvas);
  }

  destruir(): void {
    if (this.canvas) {
      this.canvas.width = 0;
      this.canvas.height = 0;
      this.canvas = null;
    }
  }
}

/**
 * Cria e inicializa o detector facial.
 * Prioriza Web Worker isolado e faz fallback automatico para a thread principal se necessario.
 */
export async function criarDetector(opcoes?: OpcoesDetector): Promise<Detector> {
  const urlModelo = opcoes?.urlModelo || '/tryon/face_landmarker.task';
  const urlWasm = opcoes?.urlWasm || '/tryon/wasm';
  const delegadoSolicitado = opcoes?.delegado || 'auto';

  let destruido = false;
  let backendAtual: 'GPU' | 'CPU' = delegadoSolicitado === 'CPU' ? 'CPU' : 'GPU';
  let usaWorker = false;

  let worker: Worker | null = null;
  let landmarkerLocal: FaceLandmarker | null = null;
  let modoLocal: 'VIDEO' | 'IMAGE' = 'VIDEO';
  let ultimoTimestampLocal = -Infinity;

  const capturador = new CapturadorQuadros();
  let contadorRequisicoes = 0;

  type RespostaWorker = {
    resolve: (res: ResultadoFace | null) => void;
    reject: (erro: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  };
  const pendentes = new Map<number, RespostaWorker>();

  const promessaPronto = (async () => {
    // 1. Tentar Web Worker
    if (!opcoes?.desabilitarWorker && (opcoes?.fabricarWorker || typeof Worker !== 'undefined')) {
      try {
        if (opcoes?.fabricarWorker) {
          worker = opcoes.fabricarWorker();
        } else {
          try {
            worker = new Worker('/tryon/worker.js');
          } catch {
            worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
          }
        }

        const prontoWorker = new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(() => {
            reject(new ErroProvador('modelo_rastreio_falhou', 'Tempo limite ao inicializar Worker'));
          }, 20000);

          if (!worker) {
            clearTimeout(timeout);
            reject(new Error('Worker nao instanciado'));
            return;
          }

          worker.onmessage = (ev) => {
            const data = ev.data;
            if (!data) return;

            if (data.type === 'ready') {
              clearTimeout(timeout);
              backendAtual = data.delegado === 'GPU' ? 'GPU' : 'CPU';
              resolve();
              return;
            }

            if (data.type === 'error' && !usaWorker) {
              clearTimeout(timeout);
              reject(new ErroProvador('modelo_rastreio_falhou'));
              return;
            }

            if (data.type === 'result' && pendentes.has(data.id)) {
              const req = pendentes.get(data.id)!;
              pendentes.delete(data.id);
              clearTimeout(req.timer);

              if (!data.temRosto) {
                req.resolve(null);
              } else {
                req.resolve({
                  pontos: data.pontos,
                  matriz: data.matriz || null,
                  larguraFrame: data.larguraFrame,
                  alturaFrame: data.alturaFrame,
                  instanteMs: data.instanteMs,
                  inferenciaMs: data.inferenciaMs,
                });
              }
              return;
            }

            if (data.type === 'error' && pendentes.has(data.id)) {
              const req = pendentes.get(data.id)!;
              pendentes.delete(data.id);
              clearTimeout(req.timer);
              req.reject(new Error(data.mensagem || 'Erro na inferencia do Worker'));
              return;
            }
          };

          worker.onerror = (err) => {
            clearTimeout(timeout);
            reject(new ErroProvador('modelo_rastreio_falhou', err.message || 'Falha no Web Worker'));
          };

          worker.postMessage({
            type: 'init',
            urlModelo,
            urlWasm,
            delegado: delegadoSolicitado,
          });
        });

        await prontoWorker;
        usaWorker = true;
        return;
      } catch (erroWorker) {
        if (worker) {
          try {
            worker.terminate();
          } catch {}
          worker = null;
        }
        // Se a fabricacao do worker falhou por erro de modelo de rastreio explicito, repassa
        if (erroWorker instanceof ErroProvador && erroWorker.codigo === 'modelo_rastreio_falhou') {
          throw erroWorker;
        }
        // Fallback para thread principal
      }
    }

    // 2. Fallback na thread principal
    try {
      const fileset = await FilesetResolver.forVisionTasks(urlWasm);
      const opcoesBase = {
        modelAssetPath: urlModelo,
        delegate: (delegadoSolicitado === 'CPU' ? 'CPU' : 'GPU') as 'GPU' | 'CPU',
      };
      const opcoesLandmarker = {
        baseOptions: opcoesBase,
        runningMode: 'VIDEO' as const,
        numFaces: 1,
        minFaceDetectionConfidence: 0.5,
        minFacePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: true,
      };

      if (delegadoSolicitado === 'CPU') {
        backendAtual = 'CPU';
        landmarkerLocal = await FaceLandmarker.createFromOptions(fileset, {
          ...opcoesLandmarker,
          baseOptions: { ...opcoesBase, delegate: 'CPU' },
        });
      } else {
        try {
          backendAtual = 'GPU';
          landmarkerLocal = await FaceLandmarker.createFromOptions(fileset, {
            ...opcoesLandmarker,
            baseOptions: { ...opcoesBase, delegate: 'GPU' },
          });
        } catch (erroGpu) {
          if (delegadoSolicitado === 'auto') {
            backendAtual = 'CPU';
            landmarkerLocal = await FaceLandmarker.createFromOptions(fileset, {
              ...opcoesLandmarker,
              baseOptions: { ...opcoesBase, delegate: 'CPU' },
            });
          } else {
            throw erroGpu;
          }
        }
      }

      modoLocal = 'VIDEO';
      usaWorker = false;
    } catch (erroLocal) {
      throw new ErroProvador('modelo_rastreio_falhou', String(erroLocal));
    }
  })();

  const detector: Detector = {
    info(): DetectorInfo {
      return {
        backend: backendAtual,
        delegado: backendAtual,
        emWorker: usaWorker,
      };
    },

    async detectarVideo(
      video: HTMLVideoElement | CanvasImageSource,
      instanteMs?: number
    ): Promise<ResultadoFace | null> {
      if (destruido) return null;
      await promessaPronto;
      if (destruido) return null;

      if (usaWorker && worker) {
        let bitmapParaTransferir: ImageBitmap;
        if (
          (typeof ImageBitmap !== 'undefined' && video instanceof ImageBitmap) ||
          (video && 'close' in video && typeof (video as any).close === 'function')
        ) {
          bitmapParaTransferir = await createImageBitmap(video);
        } else {
          try {
            const congelado = capturador.congelar(video);
            bitmapParaTransferir = await capturador.criarBitmap(congelado.canvas);
          } catch {
            bitmapParaTransferir = await createImageBitmap(video);
          }
        }

        const id = ++contadorRequisicoes;
        return new Promise<ResultadoFace | null>((resolve, reject) => {
          const timer = setTimeout(() => {
            pendentes.delete(id);
            reject(new Error('Tempo limite na deteccao de video'));
          }, 10000);

          pendentes.set(id, { resolve, reject, timer });

          try {
            worker!.postMessage(
              {
                type: 'video',
                id,
                bitmap: bitmapParaTransferir,
                instanteMs: instanteMs ?? performance.now(),
              },
              [bitmapParaTransferir]
            );
          } catch (err) {
            clearTimeout(timer);
            pendentes.delete(id);
            try {
              bitmapParaTransferir.close();
            } catch {}
            reject(err);
          }
        });
      }

      // Thread principal
      if (!landmarkerLocal) return null;
      const inicio = performance.now();
      if (modoLocal !== 'VIDEO') {
        await landmarkerLocal.setOptions({ runningMode: 'VIDEO' });
        modoLocal = 'VIDEO';
      }

      const timestamp = Math.max(ultimoTimestampLocal + 0.001, instanteMs ?? performance.now());
      ultimoTimestampLocal = timestamp;

      type FonteMediaPipe = HTMLVideoElement | HTMLImageElement | HTMLCanvasElement | ImageBitmap | ImageData | OffscreenCanvas;
      let res;
      try {
        res = landmarkerLocal.detectForVideo(video as FonteMediaPipe, timestamp);
      } catch (errInferencia) {
        if (backendAtual === 'GPU') {
          backendAtual = 'CPU';
          await landmarkerLocal.setOptions({ baseOptions: { delegate: 'CPU' } });
          res = landmarkerLocal.detectForVideo(video as FonteMediaPipe, timestamp + 0.001);
        } else {
          throw errInferencia;
        }
      }

      const inferenciaMs = performance.now() - inicio;
      const largura = (video as HTMLVideoElement).videoWidth || (video as HTMLCanvasElement).width || 640;
      const altura = (video as HTMLVideoElement).videoHeight || (video as HTMLCanvasElement).height || 480;

      if (!res || !res.faceLandmarks || res.faceLandmarks.length === 0) {
        return null;
      }

      const landmarks = res.faceLandmarks[0];
      const pontos = new Float32Array(landmarks.length * 3);
      for (let i = 0; i < landmarks.length; i++) {
        pontos[i * 3 + 0] = landmarks[i].x;
        pontos[i * 3 + 1] = landmarks[i].y;
        pontos[i * 3 + 2] = landmarks[i].z;
      }

      let matriz: Float32Array | null = null;
      if (res.facialTransformationMatrixes && res.facialTransformationMatrixes.length > 0) {
        const matData = res.facialTransformationMatrixes[0].data;
        if (matData && matData.length === 16) {
          matriz = new Float32Array(matData);
        }
      }

      return {
        pontos,
        matriz,
        larguraFrame: largura,
        alturaFrame: altura,
        instanteMs: timestamp,
        inferenciaMs,
      };
    },

    async detectarImagem(bitmap: ImageBitmap): Promise<ResultadoFace | null> {
      if (destruido) return null;
      await promessaPronto;
      if (destruido) return null;

      if (usaWorker && worker) {
        const id = ++contadorRequisicoes;
        const bitmapCopia = await createImageBitmap(bitmap);

        return new Promise<ResultadoFace | null>((resolve, reject) => {
          const timer = setTimeout(() => {
            pendentes.delete(id);
            reject(new Error('Tempo limite na deteccao de imagem'));
          }, 45000);

          pendentes.set(id, { resolve, reject, timer });

          try {
            worker!.postMessage(
              {
                type: 'imagem',
                id,
                bitmap: bitmapCopia,
              },
              [bitmapCopia]
            );
          } catch (err) {
            clearTimeout(timer);
            pendentes.delete(id);
            try {
              bitmapCopia.close();
            } catch {}
            reject(err);
          }
        });
      }

      // Thread principal
      if (!landmarkerLocal) return null;
      const inicio = performance.now();
      if (modoLocal !== 'IMAGE') {
        await landmarkerLocal.setOptions({ runningMode: 'IMAGE' });
        modoLocal = 'IMAGE';
      }

      let res;
      try {
        res = landmarkerLocal.detect(bitmap);
      } catch (errInferencia) {
        if (backendAtual === 'GPU') {
          backendAtual = 'CPU';
          await landmarkerLocal.setOptions({ baseOptions: { delegate: 'CPU' } });
          res = landmarkerLocal.detect(bitmap);
        } else {
          throw errInferencia;
        }
      }

      const inferenciaMs = performance.now() - inicio;
      const largura = bitmap.width;
      const altura = bitmap.height;

      if (!res || !res.faceLandmarks || res.faceLandmarks.length === 0) {
        return null;
      }

      const landmarks = res.faceLandmarks[0];
      const pontos = new Float32Array(landmarks.length * 3);
      for (let i = 0; i < landmarks.length; i++) {
        pontos[i * 3 + 0] = landmarks[i].x;
        pontos[i * 3 + 1] = landmarks[i].y;
        pontos[i * 3 + 2] = landmarks[i].z;
      }

      let matriz: Float32Array | null = null;
      if (res.facialTransformationMatrixes && res.facialTransformationMatrixes.length > 0) {
        const matData = res.facialTransformationMatrixes[0].data;
        if (matData && matData.length === 16) {
          matriz = new Float32Array(matData);
        }
      }

      return {
        pontos,
        matriz,
        larguraFrame: largura,
        alturaFrame: altura,
        instanteMs: performance.now(),
        inferenciaMs,
      };
    },

    destruir(): void {
      if (destruido) return;
      destruido = true;

      // Rejeita qualquer pendente
      for (const [id, req] of pendentes.entries()) {
        clearTimeout(req.timer);
        req.reject(new Error('Detector encerrado'));
      }
      pendentes.clear();

      capturador.destruir();

      if (worker) {
        try {
          worker.postMessage({ type: 'close' });
          worker.terminate();
        } catch {}
        worker = null;
      }

      if (landmarkerLocal) {
        try {
          landmarkerLocal.close();
        } catch {}
        landmarkerLocal = null;
      }
    },
  };

  await promessaPronto;
  return detector;
}
