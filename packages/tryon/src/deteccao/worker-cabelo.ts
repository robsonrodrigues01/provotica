/**
 * Worker dedicado a segmentacao de cabelo (MediaPipe ImageSegmenter multiclasse).
 * Fica separado do worker do rosto: se o modelo de cabelo falhar ou demorar, o
 * rastreio do rosto nao e afetado. Recebe um recorte do rosto e devolve so uma
 * mascara de 0 e 255 (255 onde ha cabelo). Nenhuma imagem sai do aparelho.
 */

import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';
import { binarizarCabelo } from '../render/oclusao-cabelo';

interface MensagemInit {
  type: 'init';
  urlModelo?: string;
  urlWasm?: string;
}

interface MensagemSegmentar {
  type: 'segmentar';
  id: number;
  bitmap: ImageBitmap;
}

interface MensagemFechar {
  type: 'close';
}

type MensagemRecebida = MensagemInit | MensagemSegmentar | MensagemFechar;

const escopo = globalThis as unknown as {
  onmessage: ((ev: MessageEvent<MensagemRecebida>) => void) | null;
  postMessage: (message: unknown, transfer?: Transferable[]) => void;
};

let segmentador: ImageSegmenter | null = null;

escopo.onmessage = async (evento: MessageEvent<MensagemRecebida>) => {
  const dados = evento.data;
  if (!dados) return;

  if (dados.type === 'init') {
    try {
      const fileset = await FilesetResolver.forVisionTasks(dados.urlWasm || '/tryon/wasm');
      const base = { modelAssetPath: dados.urlModelo || '/tryon/selfie_multiclass_256x256.tflite' };
      const opcoes = {
        runningMode: 'IMAGE' as const,
        outputCategoryMask: true,
        outputConfidenceMasks: false,
      };
      try {
        const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, 1) : undefined;
        segmentador = await ImageSegmenter.createFromOptions(fileset, {
          ...opcoes,
          canvas,
          baseOptions: { ...base, delegate: 'GPU' },
        });
      } catch {
        segmentador = await ImageSegmenter.createFromOptions(fileset, {
          ...opcoes,
          baseOptions: { ...base, delegate: 'CPU' },
        });
      }
      // A primeira segmentacao compila os shaders (mais de 5 s num teste real). Faz isso aqui,
      // antes de avisar que esta pronto, para o provador nao estourar o tempo limite.
      if (typeof OffscreenCanvas !== 'undefined') {
        const folha = new OffscreenCanvas(256, 256);
        folha.getContext('2d')?.fillRect(0, 0, 256, 256);
        const bitmap = await createImageBitmap(folha);
        segmentador.segment(bitmap).close();
        bitmap.close();
      }
      escopo.postMessage({ type: 'ready' });
    } catch (erro) {
      escopo.postMessage({ type: 'error', mensagem: erro instanceof Error ? erro.message : String(erro) });
    }
    return;
  }

  if (dados.type === 'segmentar') {
    const { id, bitmap } = dados;
    try {
      if (!segmentador) throw new Error('Segmentador de cabelo nao inicializado');
      const resultado = segmentador.segment(bitmap);
      const categorias = resultado.categoryMask?.getAsUint8Array();
      if (!categorias) throw new Error('Modelo sem mascara de categorias');
      const mascara = binarizarCabelo(categorias);
      resultado.close();
      escopo.postMessage(
        { type: 'result', id, mascara, largura: bitmap.width, altura: bitmap.height },
        [mascara.buffer]
      );
    } catch (erro) {
      escopo.postMessage({ type: 'error', id, mensagem: erro instanceof Error ? erro.message : String(erro) });
    } finally {
      bitmap.close();
    }
    return;
  }

  if (dados.type === 'close') {
    try {
      segmentador?.close();
    } catch {}
    segmentador = null;
  }
};
