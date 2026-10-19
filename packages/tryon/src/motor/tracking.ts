/**
 * @provotica/tryon - motor/tracking.ts
 *
 * Controle de fluxo de quadros da camera (FrameGate e CameraFramePump) e metricas de tracking.
 * Garante que apenas o quadro mais recente seja processado sem acumular inferencias.
 */

export class FrameGate {
  private busy = false;
  private lastVideoTime = -1;
  private nextAt = 0;

  public begin(agoraMs: number, videoTime: number): boolean {
    if (this.busy || agoraMs < this.nextAt || videoTime === this.lastVideoTime) {
      return false;
    }
    this.busy = true;
    this.lastVideoTime = videoTime;
    return true;
  }

  public end(startedMs: number, elapsedMs: number): void {
    this.busy = false;
    this.nextAt = startedMs + Math.max(1000 / 60, elapsedMs);
  }

  public reset(): void {
    this.busy = false;
    this.lastVideoTime = -1;
    this.nextAt = 0;
  }
}

export interface VideoElementoLike {
  readyState?: number;
  currentTime: number;
  requestVideoFrameCallback?: (cb: (now: number, metadata?: any) => void) => number;
  cancelVideoFrameCallback?: (id: number) => void;
}

export class CameraFramePump {
  private gate = new FrameGate();
  private finalizado = false;
  private callbackId = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private usaVideoCallback: boolean;

  constructor(
    private video: VideoElementoLike | HTMLVideoElement,
    private aoDetectar: (inicioMs: number) => Promise<void>,
    private aoErro: (erro: unknown) => void
  ) {
    this.usaVideoCallback = typeof (video as any)?.requestVideoFrameCallback === 'function';
  }

  public start(): void {
    this.finalizado = false;
    this.agendar();
    this.executar();
  }

  private agendar(): void {
    if (this.finalizado) return;

    const proximo = () => {
      if (!this.finalizado) {
        this.agendar();
        this.executar();
      }
    };

    if (this.usaVideoCallback && typeof (this.video as any).requestVideoFrameCallback === 'function') {
      this.callbackId = (this.video as any).requestVideoFrameCallback(proximo);
    } else if (typeof requestAnimationFrame === 'function') {
      this.callbackId = requestAnimationFrame(proximo);
    } else {
      this.callbackId = setTimeout(proximo, 1000 / 30) as any;
    }
  }

  private executar(): void {
    if (this.finalizado) return;
    if (typeof this.video.readyState === 'number' && this.video.readyState < 2) {
      return;
    }

    const agora = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!this.gate.begin(agora, this.video.currentTime)) {
      return;
    }

    void this.aoDetectar(agora)
      .catch((erro) => {
        if (!this.finalizado) {
          this.aoErro(erro);
        }
      })
      .finally(() => {
        const fim = typeof performance !== 'undefined' ? performance.now() : Date.now();
        this.gate.end(agora, fim - agora);
        if (!this.finalizado) {
          this.retryTimer = setTimeout(() => this.executar(), 0);
        }
      });
  }

  public stop(): void {
    this.finalizado = true;
    if (this.retryTimer !== undefined) {
      clearTimeout(this.retryTimer);
      this.retryTimer = undefined;
    }
    if (this.usaVideoCallback && typeof (this.video as any)?.cancelVideoFrameCallback === 'function') {
      (this.video as any).cancelVideoFrameCallback(this.callbackId);
    } else if (typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.callbackId);
    } else {
      clearTimeout(this.callbackId as any);
    }
    this.gate.reset();
  }
}

export interface InstantaneoMetricas {
  backend: string;
  renderFps: number;
  detectionFps: number;
  inferenceMs: number;
  resultAgeMs: number;
  staleResults: number;
  samples: number;
}

/**
 * Coletor de metricas de rastreamento com janela deslizante de 5000 ms.
 */
export class TrackingMetrics {
  private renders: number[] = [];
  private detections: Array<{ at: number; duration: number; age: number }> = [];
  private drops = 0;

  public rendered(now: number): void {
    this.renders.push(now);
    this.prune(now);
  }

  public detected(now: number, duration: number, age: number): void {
    this.detections.push({ at: now, duration, age });
    this.prune(now);
  }

  public dropped(): void {
    this.drops++;
  }

  private prune(now: number): void {
    const limiar = now - 5000;
    this.renders = this.renders.filter((at) => at >= limiar);
    this.detections = this.detections.filter((item) => item.at >= limiar);
  }

  public snapshot(now: number, backend: string): InstantaneoMetricas {
    this.prune(now);

    const calcFps = (instantes: number[]): number => {
      if (instantes.length <= 1) return 0;
      const primeiro = instantes[0];
      const ultimo = instantes[instantes.length - 1];
      if (ultimo <= primeiro) return 0;
      return ((instantes.length - 1) * 1000) / (ultimo - primeiro);
    };

    const media = (valores: number[]): number => {
      if (valores.length === 0) return 0;
      return valores.reduce((acc, v) => acc + v, 0) / valores.length;
    };

    return {
      backend,
      renderFps: calcFps(this.renders),
      detectionFps: calcFps(this.detections.map((d) => d.at)),
      inferenceMs: media(this.detections.map((d) => d.duration)),
      resultAgeMs: media(this.detections.map((d) => d.age)),
      staleResults: this.drops,
      samples: this.detections.length,
    };
  }
}
