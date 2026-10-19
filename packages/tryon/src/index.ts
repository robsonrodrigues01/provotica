/**
 * @provotica/tryon
 *
 * Módulo de provador virtual (Virtual Try-On) no navegador.
 *
 * Diretrizes arquiteturais e regras inegociáveis:
 * 1. O provador virtual roda exclusivamente no navegador do cliente (client-side).
 * 2. Nenhum dado biométrico ou imagem de rosto sai do aparelho do usuário (privacidade total).
 * 3. Sem previsão de movimento (filtros temporais One Euro sem extrapolação).
 * 4. Resolução alta e descarte de quadros obsoletos (idade máxima de pose 180 ms).
 */

export * from './mensagens';
export * from './tipos';
export * from './diagnostico';
export * from './provador';

// Motor matemático e estabilização
export * from './motor/tamanho';
export * from './motor/tracking';
export * from './motor/filtros';
export * from './motor/apresentacao';
export * from './motor/dp';
export * from './motor/pose';
export * from './motor/escala';
export * from './motor/ancoras';
export * from './motor/index';

// Renderizacao 3D
export * from './render/index';
export { RenderizadorOculos } from './render/renderizador';

// Deteccao facial e midia
export * from './deteccao/index';


// Compatibilidade com fase 0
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

export async function criarSessaoTryon(config: TryonConfig): Promise<TryonSession> {
  if (typeof window === 'undefined') {
    throw new Error('O provador virtual só pode ser executado no navegador (client-side).');
  }

  return {
    async iniciar() {},
    pausar() {},
    destruir() {},
    async trocarModelo(_novoGlbUrl: string) {},
  };
}
