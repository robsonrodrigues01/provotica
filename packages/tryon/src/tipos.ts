/**
 * @provotica/tryon - tipos.ts
 *
 * Contratos de tipos do provador virtual (Fase 4).
 */

import { type CodigoErro, MENSAGENS } from './mensagens';
import type { MascaraCabelo } from './deteccao/cabelo';

export type { CodigoErro };

export interface ResultadoFace {
  /** 478 pontos x, y, z normalizados entre 0 e 1 (formato MediaPipe Face Landmarker) */
  pontos: Float32Array;
  /** Matriz de transformacao facial 4x4 (16 numeros) ou null */
  matriz: Float32Array | null;
  larguraFrame: number;
  alturaFrame: number;
  instanteMs: number;
  inferenciaMs: number;
}

export interface PoseCabeca {
  /** Posicao [x, y, z] */
  posicao: [number, number, number];
  /** Rotacao como quaternion [x, y, z, w] */
  rotacao: [number, number, number, number];
  /** Fator de escala da armacao (px/mm no quadro do detector) */
  escala: number;
  /** Escala original da cabeca (px/mm) antes do ajuste de iris/espelho, para o oclusor */
  escalaCabeca?: number;
  /** Timestamp de captura/amostragem em milissegundos */
  instanteMs: number;
}

export interface Armacao {
  id: string;
  nome: string;
  glbUrl: string;
  marca?: string;
  fotoUrl?: string;
  /** Largura total da frente em mm, do cadastro. Sem ela, o modelo usa 140 mm. */
  larguraMm?: number;
}

export type ModoProvador = 'camera' | 'foto';

export interface Ponto2D {
  x: number;
  y: number;
}

export interface AncorasRosto {
  olhoEsquerdo: Ponto2D;
  olhoDireito: Ponto2D;
  ponteNariz: Ponto2D;
  distanciaOlhosPx: number;
  larguraRostoPx: number;
  inclinacaoRad: number;
}

export class ErroProvador extends Error {
  readonly codigo: CodigoErro;
  readonly mensagem: string;

  constructor(codigo: CodigoErro, mensagemCustom?: string) {
    const msg = mensagemCustom ?? MENSAGENS[codigo] ?? 'Erro no provador virtual.';
    super(msg);
    this.name = 'ErroProvador';
    this.codigo = codigo;
    this.mensagem = msg;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export interface DiagnosticoSnapshot {
  backend: string;
  delegado: 'GPU' | 'CPU' | 'auto' | string;
  fpsRender: number;
  fpsDeteccao: number;
  inferenciaMs: number;
  idadePoseMs: number;
  descartes: number;
}

export type Diagnostico = DiagnosticoSnapshot;

export type FaseProvador = 'inativo' | 'carregando' | 'camera' | 'foto' | 'erro' | 'medindo_dp';

export interface EstadoProvador {
  fase: FaseProvador;
  erro?: ErroProvador;
  tamanhoPercent: number;
  armacaoId?: string;
  temRosto: boolean;
  /** Lendo a iris nos primeiros instantes para calibrar o tamanho pessoal */
  calibrandoIris?: boolean;
  contagemDP?: number;
  dpMm?: number;
  diag?: DiagnosticoSnapshot;
  aviso?: string;
}

export interface ContratoRenderizadorOculos {
  carregarGlb(url: string, opcoes?: { larguraMm?: number }): Promise<{ larguraMm: number }>;
  definirFonte(fonte: CanvasImageSource | null, espelhado?: boolean): void;
  aplicarPose(pose: PoseCabeca, rosto: ResultadoFace | null, tamanhoPercent: number): void;
  desenhar(): void;
  redimensionar(largura: number, altura: number, dpr?: number): void;
  capturarImagem(): Promise<Blob>;
  limparOculos(): void;
  ocultarOculos?(imediato?: boolean): void;
  definirCabelo?(mascara: MascaraCabelo | null): void;
  luminanciaAtual?(): number | null;
  destruir(): void;
}

export type RenderizadorOculos = ContratoRenderizadorOculos;

export interface DetectorFace {
  detectarVideo(video: HTMLVideoElement, instanteMs: number): Promise<ResultadoFace | null>;
  detectarImagem(bitmap: ImageBitmap | HTMLCanvasElement | HTMLImageElement): Promise<ResultadoFace | null>;
  info(): { backend: 'GPU' | 'CPU' | string; delegado?: string };
  destruir(): void;
}

export interface DependenciasProvador {
  criarDetector?: (opcoes: { urlModelo?: string; urlWasm?: string; delegado?: 'GPU' | 'CPU' | 'auto' }) => Promise<DetectorFace> | DetectorFace;
  abrirCamera?: (opcoes?: { facingMode?: string; largura?: number }) => Promise<MediaStream>;
  pararCamera?: (stream: MediaStream) => void;
  criarRenderizador?: (container: HTMLElement, opcoes?: { pixelRatioMax?: number }) => Promise<RenderizadorOculos> | RenderizadorOculos;
  agora?: () => number;
  agendar?: (fn: () => void, ms: number) => { cancelar: () => void } | number | ReturnType<typeof setTimeout>;
  cancelarAgendamento?: (id: any) => void;
}

export interface OpcoesProvador {
  container: HTMLElement;
  urls?: {
    modelo?: string;
    wasm?: string;
  };
  diagnostico?: boolean;
  idadeMaxPoseMs?: number;
  /** Cabelo da franja na frente da armacao (padrao ligado; some sozinho se o modelo nao carregar) */
  cabelo?: boolean;
  aoMudar?: (estado: EstadoProvador) => void;
  dependencias?: DependenciasProvador;
}

export interface Provador {
  iniciarCamera(): Promise<void>;
  pararCamera(): void;
  carregarArmacao(armacao: Armacao): Promise<void>;
  usarFoto(arquivo: Blob): Promise<void>;
  voltarParaCamera(): Promise<void>;
  tirarFoto(): Promise<void>;
  aumentar(): void;
  diminuir(): void;
  restaurarTamanho(): void;
  tamanhoPercent(): number;
  medirDP(): Promise<{ dpMm: number; confianca: number }>;
  exportarImagem(): Promise<Blob>;
  estado(): EstadoProvador;
  destruir(): void;
}
