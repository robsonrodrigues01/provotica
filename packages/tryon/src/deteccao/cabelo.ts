/**
 * @provotica/tryon - deteccao/cabelo.ts
 *
 * Segmentacao de cabelo no aparelho. Recorta o rosto do quadro, manda para o worker
 * de cabelo e guarda a ultima mascara. E um recurso opcional: qualquer falha (modelo
 * ausente, GPU sem suporte, worker travado) desliga so o cabelo e o provador segue.
 * Regras: sem travessao e sem emoji.
 */

import { caixaDeRecorte, misturarMascara, TAMANHO_MASCARA, type CaixaNorm } from '../render/oclusao-cabelo';

export interface MascaraCabelo {
  /** 256 x 256, 255 onde ha cabelo */
  mascara: Uint8Array;
  /** Recorte do quadro a que a mascara se refere (0 a 1) */
  caixa: CaixaNorm;
}

export interface SegmentadorCabelo {
  /** Pede uma nova mascara se nao houver outra em andamento e o intervalo minimo passou. */
  atualizar(fonte: CanvasImageSource, pontos: ArrayLike<number>, agoraMs: number): void;
  ultima(): MascaraCabelo | null;
  pronto(): boolean;
  /** Esquece a ultima mascara (troca de camera ou de foto). */
  reiniciar(): void;
  fechar(): void;
}

export interface OpcoesSegmentadorCabelo {
  urlModelo?: string;
  urlWasm?: string;
  urlWorker?: string;
  /** Intervalo minimo entre segmentacoes, em ms */
  intervaloMs?: number;
  /** Chamado quando o cabelo e desligado por falha */
  aoFalhar?: (mensagem: string) => void;
}

export const INTERVALO_CABELO_MS = 120;
const TEMPO_LIMITE_MS = 4000;

/**
 * Cria o segmentador. Nunca lanca: se nao der para iniciar, devolve um segmentador
 * desligado (pronto() falso, ultima() nulo).
 */
export function criarSegmentadorCabelo(opcoes: OpcoesSegmentadorCabelo = {}): SegmentadorCabelo {
  const desligado: SegmentadorCabelo = {
    atualizar() {},
    ultima: () => null,
    pronto: () => false,
    reiniciar() {},
    fechar() {},
  };
  if (typeof Worker === 'undefined' || typeof createImageBitmap === 'undefined') return desligado;

  let worker: Worker;
  try {
    worker = new Worker(opcoes.urlWorker ?? '/tryon/worker-cabelo.js');
  } catch {
    return desligado;
  }

  let prontoAgora = false;
  let falhou = false;
  let emAndamento = false;
  let proximoId = 1;
  let idAtual = 0;
  let caixaAtual: CaixaNorm | null = null;
  let ultimoPedidoMs = -Infinity;
  let mascaraSuave: Uint8Array | null = null;
  let resultado: MascaraCabelo | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const falhar = (mensagem: string) => {
    if (falhou) return;
    falhou = true;
    prontoAgora = false;
    resultado = null;
    if (timer) clearTimeout(timer);
    try {
      worker.terminate();
    } catch {}
    opcoes.aoFalhar?.(mensagem);
  };

  worker.onmessage = (ev: MessageEvent) => {
    const d = ev.data;
    if (!d) return;
    if (d.type === 'ready') {
      prontoAgora = true;
    } else if (d.type === 'error') {
      if (d.id === undefined) {
        falhar(d.mensagem || 'Falha ao iniciar o cabelo');
      } else {
        emAndamento = false;
        if (timer) clearTimeout(timer);
      }
    } else if (d.type === 'result' && d.id === idAtual && caixaAtual) {
      emAndamento = false;
      if (timer) clearTimeout(timer);
      if (d.mascara instanceof Uint8Array && d.mascara.length === TAMANHO_MASCARA * TAMANHO_MASCARA) {
        mascaraSuave = misturarMascara(mascaraSuave, d.mascara, 0.6);
        resultado = { mascara: mascaraSuave, caixa: caixaAtual };
      }
    }
  };
  worker.onerror = (e) => falhar(e.message || 'Falha no worker de cabelo');
  worker.postMessage({ type: 'init', urlModelo: opcoes.urlModelo, urlWasm: opcoes.urlWasm });

  const intervalo = opcoes.intervaloMs ?? INTERVALO_CABELO_MS;

  return {
    atualizar(fonte, pontos, agoraMs) {
      if (falhou || !prontoAgora || emAndamento || agoraMs - ultimoPedidoMs < intervalo) return;
      const caixa = caixaDeRecorte(pontos);
      const f = fonte as unknown as { videoWidth?: number; videoHeight?: number; naturalWidth?: number; naturalHeight?: number; width?: number; height?: number };
      const fw = Number(f.videoWidth || f.naturalWidth || f.width || 0);
      const fh = Number(f.videoHeight || f.naturalHeight || f.height || 0);
      if (!caixa || fw <= 0 || fh <= 0) return;

      emAndamento = true;
      ultimoPedidoMs = agoraMs;
      const id = proximoId++;
      idAtual = id;
      caixaAtual = caixa;
      timer = setTimeout(() => falhar('Tempo esgotado na segmentacao de cabelo'), TEMPO_LIMITE_MS);

      createImageBitmap(fonte, caixa.x * fw, caixa.y * fh, caixa.w * fw, caixa.h * fh, {
        resizeWidth: TAMANHO_MASCARA,
        resizeHeight: TAMANHO_MASCARA,
        resizeQuality: 'low',
      })
        .then((bitmap) => {
          if (falhou) {
            bitmap.close();
            return;
          }
          worker.postMessage({ type: 'segmentar', id, bitmap }, [bitmap]);
        })
        .catch(() => {
          emAndamento = false;
          if (timer) clearTimeout(timer);
        });
    },
    ultima: () => resultado,
    pronto: () => prontoAgora && !falhou,
    reiniciar() {
      resultado = null;
      mascaraSuave = null;
      ultimoPedidoMs = -Infinity;
    },
    fechar() {
      falhou = true;
      prontoAgora = false;
      if (timer) clearTimeout(timer);
      try {
        worker.postMessage({ type: 'close' });
        worker.terminate();
      } catch {}
    },
  };
}

/**
 * Para uma foto parada: pede a mascara e espera ate `limiteMs`. Devolve null se o
 * modelo nao ficar pronto a tempo; nesse caso a foto segue sem o cabelo na frente.
 */
export async function segmentarFoto(
  segmentador: SegmentadorCabelo,
  fonte: CanvasImageSource,
  pontos: ArrayLike<number>,
  limiteMs = 3000
): Promise<MascaraCabelo | null> {
  segmentador.reiniciar();
  const fim = Date.now() + limiteMs;
  let passo = 0;
  while (Date.now() < fim) {
    // Um tempo "no futuro" a cada passo garante que o intervalo minimo nao bloqueie.
    segmentador.atualizar(fonte, pontos, passo++ * 10_000);
    const m = segmentador.ultima();
    if (m) return m;
    await new Promise((r) => setTimeout(r, 50));
  }
  return null;
}
