/**
 * @provotica/tryon - motor/escala-iris.ts
 *
 * Calibracao automatica da escala pessoal pela iris (portada do motor da Otica Sao Jose).
 * Usa o diametro medio da iris humana (11,7 mm, Google Research MediaPipe Iris)
 * para estimar a distancia entre os centros dos olhos da pessoa no proprio aparelho.
 * Regras: sem travessao e sem emoji.
 */

import type { PoseCabeca, ResultadoFace } from '../tipos';
import { quaternionParaEuler } from './pose';

const IRIS_MM = 11.7;
/** Distancia media entre centros dos olhos (~0,98 da DP media de 63 mm). */
export const EYE_MID_PRIOR_MM = 62;
/** Referencia usada em escalaInicial. */
export const EYE_MID_REFERENCE_MM = 63;
/** Peso da medida pela iris na combinacao com a media populacional. */
const IRIS_WEIGHT = 0.6;
const MIN_MM = 56;
const MAX_MM = 68;
const MIN_SAMPLES = 15;
const MAX_SAMPLES = 90;
/** So mede com o rosto quase de frente (15 graus em radianos). */
const MAX_ANGLE = (15 * Math.PI) / 180;

/** Tempo maximo da calibracao automatica pela iris antes de exibir com a media. */
export const CALIBRACAO_IRIS_MAX_MS = 2500;

/**
 * Fator de visao de espelho (portado de APP_CONFIG.mirrorViewScale da Otica Sao Jose):
 * a camera frontal fica perto (~35 cm), estreitando as laterais do rosto em relacao a frente.
 */
export const MIRROR_VIEW_SCALE = 0.9;

type Ponto = { x: number; y: number };

function lerPontoPx(
  pontos: Float32Array,
  indice: number,
  largura: number,
  altura: number
): Ponto | null {
  const x = pontos[indice * 3] * largura;
  const y = pontos[indice * 3 + 1] * altura;
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

const dist = (a: Ponto, b: Ponto) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Estima a distancia entre os centros dos olhos em mm pela iris em um quadro.
 * Aceita os 478 pontos normalizados do MediaPipe junto com largura/altura do quadro.
 * Retorna null se a leitura nao for confiavel (iris pequena ou muito diferente entre os lados).
 */
export function eyeMidFromIris(
  pontos: Float32Array | undefined,
  larguraFrame: number,
  alturaFrame: number
): number | null {
  if (!pontos || pontos.length < 478 * 3 || larguraFrame <= 0 || alturaFrame <= 0) return null;
  const ids = [33, 133, 362, 263, 469, 471, 474, 476];
  const p: Record<number, Ponto> = {};
  for (const id of ids) {
    const v = lerPontoPx(pontos, id, larguraFrame, alturaFrame);
    if (!v) return null;
    p[id] = v;
  }

  const irisA = dist(p[469], p[471]);
  const irisB = dist(p[474], p[476]);
  const iris = (irisA + irisB) / 2;
  if (irisA < 6 || irisB < 6 || Math.abs(irisA - irisB) / iris > 0.25) return null;

  const meio = (a: Ponto, b: Ponto): Ponto => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const eyeMidPx = dist(meio(p[33], p[133]), meio(p[362], p[263]));
  const mm = (eyeMidPx / iris) * IRIS_MM;
  return mm >= 48 && mm <= 76 ? mm : null;
}

/** Combina a medida pela iris com a media populacional e limita a faixa. */
export function blendEyeMid(irisMm: number | null): number {
  const v =
    irisMm === null
      ? EYE_MID_PRIOR_MM
      : IRIS_WEIGHT * irisMm + (1 - IRIS_WEIGHT) * EYE_MID_PRIOR_MM;
  return Math.min(MAX_MM, Math.max(MIN_MM, v));
}

/**
 * Acumula leituras frontais ao vivo e retorna a mediana combinada.
 * Apos 15 leituras validas, ready fica true.
 */
export class EstimadorEscalaIris {
  private amostras: number[] = [];

  public registrar(rosto: ResultadoFace, pose: PoseCabeca): void {
    const { yaw, pitch } = quaternionParaEuler(pose.rotacao);
    if (Math.abs(yaw) > MAX_ANGLE || Math.abs(pitch) > MAX_ANGLE) return;
    const mm = eyeMidFromIris(rosto.pontos, rosto.larguraFrame, rosto.alturaFrame);
    if (mm === null) return;
    this.amostras.push(mm);
    if (this.amostras.length > MAX_SAMPLES) {
      this.amostras.shift();
    }
  }

  public eyeMidMm(): number {
    if (this.amostras.length < MIN_SAMPLES) return blendEyeMid(null);
    const ordenadas = [...this.amostras].sort((a, b) => a - b);
    return blendEyeMid(ordenadas[Math.floor(ordenadas.length / 2)]);
  }

  public get contagem(): number {
    return this.amostras.length;
  }

  public get pronto(): boolean {
    return this.amostras.length >= MIN_SAMPLES;
  }

  public reiniciar(): void {
    this.amostras = [];
  }
}

/**
 * Aplica a escala pessoal (pela iris ou DP medida) e o fator de espelho na pose,
 * preservando escalaCabeca original para o oclusor da cabeca nao encolher com a armacao.
 */
export function aplicarEscalaPessoal(
  pose: PoseCabeca,
  eyeMidMm: number,
  fatorEspelho = MIRROR_VIEW_SCALE
): PoseCabeca {
  if (!Number.isFinite(eyeMidMm) || eyeMidMm <= 0) return pose;
  const razao = (EYE_MID_REFERENCE_MM / eyeMidMm) * fatorEspelho;
  const escalaCabeca = pose.escalaCabeca ?? pose.escala;
  return {
    ...pose,
    escalaCabeca,
    escala: pose.escala * razao,
  };
}
