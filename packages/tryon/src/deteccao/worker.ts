/**
 * Worker dedicado para inferencia do MediaPipe Face Landmarker.
 * Executa fora da thread principal para manter a interface e renderizacao a 60 FPS.
 * Recebe quadros via transferencia de ImageBitmap e retorna exclusivamente numeros primitivos.
 */

import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

interface MensagemInit {
  type: 'init';
  urlModelo?: string;
  urlWasm?: string;
  delegado?: 'GPU' | 'CPU' | 'auto';
}

interface MensagemFrameVideo {
  type: 'video';
  id: number;
  bitmap: ImageBitmap;
  instanteMs?: number;
}

interface MensagemFrameImagem {
  type: 'imagem';
  id: number;
  bitmap: ImageBitmap;
}

interface MensagemFechar {
  type: 'close';
}

type MensagemRecebida = MensagemInit | MensagemFrameVideo | MensagemFrameImagem | MensagemFechar;

const escopo = globalThis as unknown as {
  onmessage: ((ev: MessageEvent<MensagemRecebida>) => void) | null;
  postMessage: (message: unknown, transfer?: Transferable[]) => void;
};

let landmarker: FaceLandmarker | null = null;
let delegadoAtual: 'GPU' | 'CPU' = 'CPU';
let modoAtual: 'VIDEO' | 'IMAGE' = 'VIDEO';
let ultimoTimestamp = -Infinity;

function proximoTimestamp(at: number): number {
  ultimoTimestamp = Math.max(ultimoTimestamp + 0.001, at);
  return ultimoTimestamp;
}

escopo.onmessage = async (evento: MessageEvent<MensagemRecebida>) => {
  const dados = evento.data;
  if (!dados) return;

  if (dados.type === 'init') {
    const urlModelo = dados.urlModelo || '/tryon/face_landmarker.task';
    const urlWasm = dados.urlWasm || '/tryon/wasm';
    const delegadoDesejado = dados.delegado || 'auto';

    try {
      const fileset = await FilesetResolver.forVisionTasks(urlWasm);

      const opcoesBase = {
        modelAssetPath: urlModelo,
        delegate: (delegadoDesejado === 'CPU' ? 'CPU' : 'GPU') as 'GPU' | 'CPU',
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

      if (delegadoDesejado === 'CPU') {
        delegadoAtual = 'CPU';
        landmarker = await FaceLandmarker.createFromOptions(fileset, {
          ...opcoesLandmarker,
          baseOptions: { ...opcoesBase, delegate: 'CPU' },
        });
      } else {
        // Tenta GPU primeiro com fallback seguro para CPU em caso de falha de WebGL
        try {
          delegadoAtual = 'GPU';
          const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, 1) : undefined;
          landmarker = await FaceLandmarker.createFromOptions(fileset, {
            ...opcoesLandmarker,
            canvas,
            baseOptions: { ...opcoesBase, delegate: 'GPU' },
          });
        } catch (erroGpu) {
          if (delegadoDesejado === 'auto') {
            delegadoAtual = 'CPU';
            landmarker = await FaceLandmarker.createFromOptions(fileset, {
              ...opcoesLandmarker,
              baseOptions: { ...opcoesBase, delegate: 'CPU' },
            });
          } else {
            throw erroGpu;
          }
        }
      }

      modoAtual = 'VIDEO';
      escopo.postMessage({ type: 'ready', delegado: delegadoAtual });
    } catch (erro) {
      console.error('[WORKER INIT ERROR]', erro);
      escopo.postMessage({
        type: 'error',
        codigo: 'modelo_rastreio_falhou',
        mensagem: erro instanceof Error ? erro.message : String(erro),
      });
    }
    return;
  }

  if (dados.type === 'video') {
    const { id, bitmap, instanteMs } = dados;
    const inicio = performance.now();
    try {
      if (!landmarker) {
        throw new Error('Detector facial nao inicializado');
      }

      if (modoAtual !== 'VIDEO') {
        await landmarker.setOptions({ runningMode: 'VIDEO' });
        modoAtual = 'VIDEO';
      }

      const timestamp = proximoTimestamp(instanteMs ?? performance.now());
      let resultado;
      try {
        resultado = landmarker.detectForVideo(bitmap, timestamp);
      } catch (erroInferencia) {
        if (delegadoAtual === 'GPU') {
          delegadoAtual = 'CPU';
          await landmarker.setOptions({ baseOptions: { delegate: 'CPU' } });
          resultado = landmarker.detectForVideo(bitmap, proximoTimestamp(performance.now()));
        } else {
          throw erroInferencia;
        }
      }

      const inferenciaMs = performance.now() - inicio;
      const larguraFrame = bitmap.width;
      const alturaFrame = bitmap.height;

      if (!resultado || !resultado.faceLandmarks || resultado.faceLandmarks.length === 0) {
        escopo.postMessage({
          type: 'result',
          id,
          temRosto: false,
          larguraFrame,
          alturaFrame,
          instanteMs: timestamp,
          inferenciaMs,
        });
      } else {
        const rawLandmarks = resultado.faceLandmarks[0];
        const totalPontos = rawLandmarks.length;
        const pontos = new Float32Array(totalPontos * 3);
        for (let i = 0; i < totalPontos; i++) {
          pontos[i * 3 + 0] = rawLandmarks[i].x;
          pontos[i * 3 + 1] = rawLandmarks[i].y;
          pontos[i * 3 + 2] = rawLandmarks[i].z;
        }

        let matriz: Float32Array | null = null;
        if (resultado.facialTransformationMatrixes && resultado.facialTransformationMatrixes.length > 0) {
          const dadosMatriz = resultado.facialTransformationMatrixes[0].data;
          if (dadosMatriz && dadosMatriz.length === 16) {
            matriz = new Float32Array(dadosMatriz);
          }
        }

        const transfer: Transferable[] = [pontos.buffer];
        if (matriz) transfer.push(matriz.buffer);

        escopo.postMessage(
          {
            type: 'result',
            id,
            temRosto: true,
            pontos,
            matriz,
            larguraFrame,
            alturaFrame,
            instanteMs: timestamp,
            inferenciaMs,
          },
          transfer
        );
      }
    } catch (erro) {
      escopo.postMessage({
        type: 'error',
        id,
        mensagem: erro instanceof Error ? erro.message : String(erro),
      });
    } finally {
      bitmap.close();
    }
    return;
  }

  if (dados.type === 'imagem') {
    const { id, bitmap } = dados;
    const inicio = performance.now();
    try {
      if (!landmarker) {
        throw new Error('Detector facial nao inicializado');
      }

      if (modoAtual !== 'IMAGE') {
        await landmarker.setOptions({ runningMode: 'IMAGE' });
        modoAtual = 'IMAGE';
      }

      let resultado;
      try {
        resultado = landmarker.detect(bitmap);
      } catch (erroInferencia) {
        if (delegadoAtual === 'GPU') {
          delegadoAtual = 'CPU';
          await landmarker.setOptions({ baseOptions: { delegate: 'CPU' } });
          resultado = landmarker.detect(bitmap);
        } else {
          throw erroInferencia;
        }
      }

      const inferenciaMs = performance.now() - inicio;
      const larguraFrame = bitmap.width;
      const alturaFrame = bitmap.height;

      if (!resultado || !resultado.faceLandmarks || resultado.faceLandmarks.length === 0) {
        escopo.postMessage({
          type: 'result',
          id,
          temRosto: false,
          larguraFrame,
          alturaFrame,
          instanteMs: performance.now(),
          inferenciaMs,
        });
      } else {
        const rawLandmarks = resultado.faceLandmarks[0];
        const totalPontos = rawLandmarks.length;
        const pontos = new Float32Array(totalPontos * 3);
        for (let i = 0; i < totalPontos; i++) {
          pontos[i * 3 + 0] = rawLandmarks[i].x;
          pontos[i * 3 + 1] = rawLandmarks[i].y;
          pontos[i * 3 + 2] = rawLandmarks[i].z;
        }

        let matriz: Float32Array | null = null;
        if (resultado.facialTransformationMatrixes && resultado.facialTransformationMatrixes.length > 0) {
          const dadosMatriz = resultado.facialTransformationMatrixes[0].data;
          if (dadosMatriz && dadosMatriz.length === 16) {
            matriz = new Float32Array(dadosMatriz);
          }
        }

        const transfer: Transferable[] = [pontos.buffer];
        if (matriz) transfer.push(matriz.buffer);

        escopo.postMessage(
          {
            type: 'result',
            id,
            temRosto: true,
            pontos,
            matriz,
            larguraFrame,
            alturaFrame,
            instanteMs: performance.now(),
            inferenciaMs,
          },
          transfer
        );
      }
    } catch (erro) {
      escopo.postMessage({
        type: 'error',
        id,
        mensagem: erro instanceof Error ? erro.message : String(erro),
      });
    } finally {
      bitmap.close();
    }
    return;
  }

  if (dados.type === 'close') {
    if (landmarker) {
      try {
        landmarker.close();
      } catch {}
      landmarker = null;
    }
  }
};
