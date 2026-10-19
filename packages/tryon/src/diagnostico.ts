/**
 * @provotica/tryon - diagnostico.ts
 *
 * Métrica e diagnóstico de desempenho em tempo real para o provador.
 * Ativado somente com ?diag=1 na URL.
 * Regra de privacidade: nenhum dado do rosto nem imagem é gravado ou enviado.
 */

import type { DiagnosticoSnapshot } from './tipos';

declare global {
  interface Window {
    __provadorDiag?: DiagnosticoSnapshot;
  }
}

/**
 * Verifica se o modo de diagnóstico está ativado na URL (?diag=1).
 */
export function diagnosticoAtivo(busca?: string): boolean {
  const search = busca ?? (typeof window !== 'undefined' ? window.location?.search ?? '' : '');
  return /[?&]diag=1(?:&|$)/.test(search);
}

const num = (valor: unknown): number => (typeof valor === 'number' && Number.isFinite(valor) ? valor : 0);
const txt = (valor: unknown): string => (typeof valor === 'string' ? valor.slice(0, 24) : '-');

/**
 * Formata as métricas de diagnóstico em linhas amigáveis com rótulos estritos.
 */
export function formatarDiagnostico(snapshot: Partial<DiagnosticoSnapshot> | null | undefined): string[] {
  if (!snapshot) {
    return ['diag: aguardando câmera'];
  }

  const backendStr = txt(snapshot.backend);
  const delegadoStr = snapshot.delegado ? ` (${txt(snapshot.delegado)})` : '';

  return [
    `backend ${backendStr}${delegadoStr}`,
    `render ${num(snapshot.fpsRender).toFixed(0)} fps`,
    `detecção ${num(snapshot.fpsDeteccao).toFixed(0)} fps`,
    `inferência ${num(snapshot.inferenciaMs).toFixed(0)} ms`,
    `idade da pose ${num(snapshot.idadePoseMs).toFixed(0)} ms`,
    `descartes ${num(snapshot.descartes)}`,
  ];
}

/**
 * Coletor leve de métricas de FPS, inferência e latência em janelas de tempo deslizantes.
 */
export class ColetorDiagnostico {
  private renders: number[] = [];
  private deteccoes: { at: number; duracao: number; idade: number }[] = [];
  private totalDescartes = 0;
  private backend = 'desconhecido';
  private delegado = 'auto';

  definirBackend(backend: string, delegado: string = 'auto') {
    this.backend = backend;
    this.delegado = delegado;
  }

  renderizado(agora: number) {
    this.renders.push(agora);
    this.podar(agora);
  }

  detectado(agora: number, duracaoMs: number, idadeMs: number) {
    this.deteccoes.push({ at: agora, duracao: duracaoMs, idade: idadeMs });
    this.podar(agora);
  }

  descartado() {
    this.totalDescartes++;
  }

  private podar(agora: number) {
    // Janela leve de 2 segundos para cálculo rápido de taxas
    const limite = agora - 2000;
    this.renders = this.renders.filter((at) => at >= limite);
    this.deteccoes = this.deteccoes.filter((d) => d.at >= limite);
  }

  snapshot(agora: number): DiagnosticoSnapshot {
    this.podar(agora);

    const taxaFps = (tempos: number[]) => {
      if (tempos.length < 2) return 0;
      const primeiro = tempos[0];
      const ultimo = tempos[tempos.length - 1];
      const intervalo = ultimo - primeiro;
      return intervalo > 0 ? ((tempos.length - 1) * 1000) / intervalo : 0;
    };

    const media = (valores: number[]) => (valores.length ? valores.reduce((a, b) => a + b, 0) / valores.length : 0);

    const snap: DiagnosticoSnapshot = {
      backend: this.backend,
      delegado: this.delegado,
      fpsRender: taxaFps(this.renders),
      fpsDeteccao: taxaFps(this.deteccoes.map((d) => d.at)),
      inferenciaMs: media(this.deteccoes.map((d) => d.duracao)),
      idadePoseMs: media(this.deteccoes.map((d) => d.idade)),
      descartes: this.totalDescartes,
    };

    if (typeof window !== 'undefined') {
      window.__provadorDiag = snap;
    }

    return snap;
  }

  reset() {
    this.renders = [];
    this.deteccoes = [];
    this.totalDescartes = 0;
    if (typeof window !== 'undefined') {
      delete window.__provadorDiag;
    }
  }
}

/**
 * Cria e atualiza o overlay de diagnóstico visual sobre o container se ?diag=1 estiver ativo.
 */
export function iniciarOverlayDiagnostico(
  stage: HTMLElement,
  ler: () => DiagnosticoSnapshot | null,
  search?: string
): (() => void) | null {
  if (!diagnosticoAtivo(search)) {
    return null;
  }

  const box = document.createElement('pre');
  box.id = 'diagnostics-overlay';
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText =
    'position:absolute;left:8px;top:calc(68px + env(safe-area-inset-top,0px));z-index:9999;margin:0;padding:6px 8px;border-radius:8px;background:rgba(0,0,0,.65);color:#e5ff00;font:11px/1.45 ui-monospace,Menlo,monospace;pointer-events:none;white-space:pre';

  stage.appendChild(box);

  const atualizar = () => {
    box.textContent = formatarDiagnostico(ler()).join('\n');
  };

  atualizar();
  const timer = window.setInterval(atualizar, 500);

  return () => {
    window.clearInterval(timer);
    box.remove();
  };
}
