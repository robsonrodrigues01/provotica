/**
 * @provotica/tryon
 *
 * Modulo de provador virtual (Virtual Try-On).
 *
 * Diretrizes arquiteturais:
 * 1. O provador virtual roda exclusivamente no navegador do cliente (client-side).
 * 2. Nenhum dado biometrico ou imagem de rosto sai do aparelho do usuario (privacidade total).
 * 3. O modelo 3D (arquivo .glb) e carregado diretamente no cliente para renderizacao local sobre o feed de video ou foto local.
 *
 * O motor de encaixe (pontos do rosto, posicao da armacao e camera) veio da
 * demonstracao comercial, em apps/comercial, que o usa para montar o provador.
 */

export * from './contracts.js';
export * from './anchors.js';
export * from './placement.js';
export * from './camera.js';

export interface TryonConfig {
  canvasElement?: HTMLCanvasElement;
  videoElement?: HTMLVideoElement;
  modeloGlbUrl: string;
  largura?: number;
  altura?: number;
}

export interface TryonSession {
  iniciar: () => Promise<void>;
  pausar: () => void;
  destruir: () => void;
  trocarModelo: (novoGlbUrl: string) => Promise<void>;
}

/**
 * Placeholder para inicializacao da sessao de provador virtual no cliente.
 * Toda a inferencia e sobreposicao ocorre no dispositivo do usuario.
 */
export async function criarSessaoTryon(config: TryonConfig): Promise<TryonSession> {
  if (typeof window === "undefined") {
    throw new Error("O provador virtual so pode ser executado no navegador (client-side).");
  }

  // Placeholder da integracao client-side com motor de renderizacao WebGL/WebXR/FaceMesh
  return {
    async iniciar() {
      // Inicia stream de camera local e renderizacao no canvas
    },
    pausar() {
      // Pausa tracking
    },
    destruir() {
      // Libera stream de camera e recursos de GPU
    },
    async trocarModelo(_novoGlbUrl: string) {
      // Atualiza modelo 3D ativo na sessao
    },
  };
}
