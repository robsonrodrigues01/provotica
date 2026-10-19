import type { ResultadoFace } from '../tipos';
import { obterCoord, rostoCortado } from './ancoras';
import { matrizParaEuler } from './pose';

// MediaPipe Iris (Google Research, 2020): diametro horizontal medio de 11,7 mm (+/- 0,5 mm)
export const DIAMETRO_IRIS_REFERENCIA_MM = 11.7;
export const DURACAO_CALIBRACAO_MS = 3000;
export const CALIBRATION_DURATION_MS = DURACAO_CALIBRACAO_MS;
export const DP_MIN_MM = 45;
export const DP_MAX_MM = 80;

export interface MovimentoRosto {
  x: number;
  y: number;
  span: number;
  yaw: number;
  pitch: number;
  roll: number;
}

export interface QualidadeCaptura {
  posicao: boolean;
  frontal: boolean;
  olhos: boolean;
  iluminacao: boolean;
  dpEstimada: number | null;
  boa: boolean;
  movimento?: MovimentoRosto;
  razaoLarguraRosto?: number | null;

  // Propriedades de compatibilidade em ingles
  position: boolean;
  eyes: boolean;
  lighting: boolean;
  estimatedPD: number | null;
  good: boolean;
  faceWidthRatio?: number | null;
  motion?: MovimentoRosto;
}

export function qualidadeVazia(): QualidadeCaptura {
  return {
    posicao: false,
    frontal: false,
    olhos: false,
    iluminacao: false,
    dpEstimada: null,
    boa: false,
    razaoLarguraRosto: null,

    position: false,
    eyes: false,
    lighting: false,
    estimatedPD: null,
    good: false,
    faceWidthRatio: null,
  };
}

export const emptyQuality = qualidadeVazia;

function obterPonto(resultado: any, idx: number): { x: number; y: number } | null {
  if (resultado.faceLandmarks && resultado.faceLandmarks[0]) {
    const pt = resultado.faceLandmarks[0][idx];
    if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y) && pt.x >= 0 && pt.x <= 1 && pt.y >= 0 && pt.y <= 1) {
      return { x: pt.x, y: pt.y };
    }
    return null;
  }
  if (resultado.pontos) {
    const pt = obterCoord(resultado.pontos, idx);
    if (pt && pt.x >= 0 && pt.x <= 1 && pt.y >= 0 && pt.y <= 1) {
      return { x: pt.x, y: pt.y };
    }
    return null;
  }
  return null;
}

function distancia(a: { x: number; y: number }, b: { x: number; y: number }, w: number, h: number): number {
  return Math.hypot((a.x - b.x) * w, (a.y - b.y) * h);
}

/**
 * Avalia se o enquadramento, iluminacao e postura facial estao adequados para
 * medicao confiavel da Distancia Pupilar (DP) pela iris.
 */
export function avaliarQualidade(
  resultado: ResultadoFace | any,
  largura: number,
  altura: number,
  luminancia: number | null = 120
): QualidadeCaptura {
  const q = qualidadeVazia();
  if (!resultado || largura <= 0 || altura <= 0) return q;

  if (resultado.faceLandmarks && resultado.faceLandmarks.length !== 1) return q;

  const indicesObrigatorios = [33, 133, 362, 263, 168, 159, 145, 386, 374];
  const pontosMap: Record<number, { x: number; y: number }> = {};
  for (const idx of indicesObrigatorios) {
    const p = obterPonto(resultado, idx);
    if (!p) return q;
    pontosMap[idx] = p;
  }

  const marcosArray = resultado.faceLandmarks ? resultado.faceLandmarks[0] : resultado.pontos;
  const cortado = rostoCortado(marcosArray);

  const spanOlhos = distancia(pontosMap[33], pontosMap[263], largura, altura) / largura;
  const p168 = pontosMap[168];

  const posicaoOk =
    !cortado &&
    p168.x >= 0.25 &&
    p168.x <= 0.75 &&
    p168.y >= 0.2 &&
    p168.y <= 0.75 &&
    spanOlhos >= 0.12 &&
    spanOlhos <= 0.65;

  q.posicao = posicaoOk;
  q.position = posicaoOk;

  // Orientacao frontal
  let matriz: any = null;
  if (resultado.facialTransformationMatrixes?.[0]?.data) {
    matriz = resultado.facialTransformationMatrixes[0].data;
  } else if (resultado.matriz) {
    matriz = resultado.matriz;
  }

  if (matriz && matriz.length >= 16 && Array.from(matriz as number[]).every(Number.isFinite)) {
    const pose = matrizParaEuler(matriz);
    const deg = 180 / Math.PI;
    const motion: MovimentoRosto = {
      x: p168.x,
      y: p168.y,
      span: spanOlhos,
      yaw: pose.yaw,
      pitch: pose.pitch,
      roll: pose.roll,
    };
    q.movimento = motion;
    q.motion = motion;

    const frontalOk =
      Math.abs(pose.yaw * deg) <= 12 &&
      Math.abs(pose.pitch * deg) <= 12 &&
      Math.abs(pose.roll * deg) <= 10;
    q.frontal = frontalOk;
  } else {
    q.frontal = false;
  }

  // Abertura dos olhos (evitar piscadas ou olhos fechados)
  const distAberturaDir = distancia(pontosMap[159], pontosMap[145], largura, altura);
  const distLarguraDir = distancia(pontosMap[33], pontosMap[133], largura, altura);
  const distAberturaEsq = distancia(pontosMap[386], pontosMap[374], largura, altura);
  const distLarguraEsq = distancia(pontosMap[362], pontosMap[263], largura, altura);

  const aberturaDir = distLarguraDir > 0 ? distAberturaDir / distLarguraDir : 0;
  const aberturaEsq = distLarguraEsq > 0 ? distAberturaEsq / distLarguraEsq : 0;

  const olhosOk =
    Number.isFinite(aberturaDir) &&
    Number.isFinite(aberturaEsq) &&
    aberturaDir >= 0.12 &&
    aberturaEsq >= 0.12;

  q.olhos = olhosOk;
  q.eyes = olhosOk;

  // Iluminacao
  const luzOk =
    luminancia !== null &&
    Number.isFinite(luminancia) &&
    luminancia >= 35 &&
    luminancia <= 235;
  q.iluminacao = luzOk;
  q.lighting = luzOk;

  q.boa = q.posicao && q.frontal && q.olhos && q.iluminacao;
  q.good = q.boa;

  // Estimativa pela iris
  const indicesIris = [468, 469, 471, 473, 474, 476];
  const irisMap: Record<number, { x: number; y: number }> = {};
  let irisValida = true;
  for (const idx of indicesIris) {
    const pt = obterPonto(resultado, idx);
    if (!pt) {
      irisValida = false;
      break;
    }
    irisMap[idx] = pt;
  }

  if (q.boa && irisValida) {
    const diametroR = distancia(irisMap[469], irisMap[471], largura, altura);
    const diametroL = distancia(irisMap[474], irisMap[476], largura, altura);
    const mediaDiametro = (diametroR + diametroL) / 2;
    const razaoDiametros = mediaDiametro > 0 ? Math.abs(diametroR - diametroL) / mediaDiametro : 1;

    const dentroDoOlho = (
      centro: { x: number; y: number },
      cantoA: { x: number; y: number },
      cantoB: { x: number; y: number }
    ): boolean => {
      const minX = Math.min(cantoA.x, cantoB.x) - 0.005;
      const maxX = Math.max(cantoA.x, cantoB.x) + 0.005;
      const mediaY = (cantoA.y + cantoB.y) / 2;
      return centro.x >= minX && centro.x <= maxX && Math.abs(centro.y - mediaY) < 0.04;
    };

    if (
      diametroR >= 4 &&
      diametroL >= 4 &&
      razaoDiametros <= 0.18 &&
      dentroDoOlho(irisMap[468], pontosMap[33], pontosMap[133]) &&
      dentroDoOlho(irisMap[473], pontosMap[362], pontosMap[263])
    ) {
      const distInterocular = distancia(irisMap[468], irisMap[473], largura, altura);
      const estimativa = (distInterocular / mediaDiametro) * DIAMETRO_IRIS_REFERENCIA_MM;

      if (estimativa >= DP_MIN_MM && estimativa <= DP_MAX_MM) {
        q.dpEstimada = estimativa;
        q.estimatedPD = estimativa;
      }

      const p234 = obterPonto(resultado, 234);
      const p454 = obterPonto(resultado, 454);
      if (p234 && p454) {
        const largRosto = distancia(p234, p454, largura, altura);
        const razaoRosto = distInterocular > 0 ? largRosto / distInterocular : 0;
        if (razaoRosto >= 1.4 && razaoRosto <= 3.5) {
          q.razaoLarguraRosto = razaoRosto;
          q.faceWidthRatio = razaoRosto;
        }
      }
    }
  }

  return q;
}

export const assessCapture = avaliarQualidade;

export interface AmostraDP {
  instanteMs: number;
  dp: number;
  razaoRosto: number | null;
}

export interface ResultadoCalibracaoDP {
  dpMm: number | null;
  confianca: number;
  amostras: number;
}

/**
 * Sessao de calibracao de Distancia Pupilar de 3000 ms.
 * Acumula amostras do diametro da iris em pixels sobre o feed da camera,
 * descarta amostras com movimento ou qualidade degradada,
 * e computa a mediana final da DP.
 */
export class CalibracaoDP {
  private amostras: AmostraDP[] = [];
  public qualidade: QualidadeCaptura = qualidadeVazia();
  public estimativa: number | null = null;
  public razaoLarguraRosto: number | null = null;
  public pronto = false;
  public estavelConcluido = false;
  public tempoDecorridoMs = 0;
  public motivoReset: 'movement' | 'quality' | 'gap' | null = null;

  private instanteInicioMs: number | null = null;
  private ultimoInstanteMs = -Infinity;
  private linhaBaseMovimento?: MovimentoRosto;

  // Getters e aliases para compatibilidade
  public get quality(): QualidadeCaptura { return this.qualidade; }
  public get estimate(): number | null { return this.estimativa; }
  public get faceWidthRatio(): number | null { return this.razaoLarguraRosto; }
  public get ready(): boolean { return this.pronto; }
  public get stableComplete(): boolean { return this.estavelConcluido; }
  public get elapsedMs(): number { return this.tempoDecorridoMs; }
  public get resetReason(): 'movement' | 'quality' | 'gap' | null { return this.motivoReset; }

  public get segundosRestantes(): number {
    if (this.estavelConcluido) return 0;
    return Math.max(1, Math.ceil((DURACAO_CALIBRACAO_MS - this.tempoDecorridoMs) / 1000));
  }

  public get secondsRemaining(): number {
    return this.segundosRestantes;
  }

  public atualizar(qualidade: QualidadeCaptura, timestampMs: number, foto = false): void {
    if (this.estavelConcluido && !foto) return;
    this.qualidade = qualidade;
    this.motivoReset = null;

    if (!qualidade.boa && !qualidade.good) {
      this.limpar();
      this.motivoReset = 'quality';
      return;
    }

    if (foto) {
      this.estavelConcluido = true;
      this.tempoDecorridoMs = DURACAO_CALIBRACAO_MS;
      const dp = qualidade.dpEstimada ?? qualidade.estimatedPD;
      this.estimativa = dp === null ? null : Math.round(dp);
      this.razaoLarguraRosto = qualidade.razaoLarguraRosto ?? qualidade.faceWidthRatio ?? null;
      this.pronto = this.estimativa !== null;
      return;
    }

    const mov = qualidade.movimento ?? qualidade.motion;
    if (!mov) {
      this.limpar();
      this.motivoReset = 'quality';
      return;
    }

    if (timestampMs - this.ultimoInstanteMs > 250) {
      this.limpar();
      this.motivoReset = 'gap';
    }
    this.ultimoInstanteMs = timestampMs;

    if (this.linhaBaseMovimento) {
      const a = mov;
      const b = this.linhaBaseMovimento;
      const translacao = Math.hypot(a.x - b.x, a.y - b.y) / b.span;
      const rotacao = Math.max(
        Math.abs(a.yaw - b.yaw),
        Math.abs(a.pitch - b.pitch),
        Math.abs(a.roll - b.roll)
      );

      if (translacao > 0.04 || Math.abs(a.span / b.span - 1) > 0.04 || rotacao > Math.PI / 60) {
        this.limpar();
        this.ultimoInstanteMs = timestampMs;
        this.motivoReset = 'movement';
      }
    }

    if (this.instanteInicioMs === null) {
      this.instanteInicioMs = timestampMs;
      this.linhaBaseMovimento = { ...mov };
    }

    const dpVal = qualidade.dpEstimada ?? qualidade.estimatedPD;
    if (dpVal !== null && Number.isFinite(dpVal)) {
      this.amostras.push({
        instanteMs: timestampMs,
        dp: dpVal,
        razaoRosto: qualidade.razaoLarguraRosto ?? qualidade.faceWidthRatio ?? null,
      });
    }

    this.tempoDecorridoMs = Math.max(0, timestampMs - this.instanteInicioMs);
    this.estavelConcluido = this.tempoDecorridoMs >= DURACAO_CALIBRACAO_MS;

    const valores = this.amostras.map((s) => s.dp).sort((a, b) => a - b);
    const spread =
      valores.length > 0
        ? valores[Math.floor((valores.length - 1) * 0.9)] -
          valores[Math.floor((valores.length - 1) * 0.1)]
        : Infinity;

    this.pronto = this.estavelConcluido && valores.length >= 20 && spread <= 2.5;

    if (this.pronto) {
      const mediana = (v: number[]): number => {
        const sorted = [...v].sort((a, b) => a - b);
        return sorted[Math.floor(sorted.length / 2)];
      };
      this.estimativa = Math.round(mediana(valores));
      const ratios = this.amostras
        .map((s) => s.razaoRosto)
        .filter((val): val is number => val !== null);
      this.razaoLarguraRosto = ratios.length >= 20 ? mediana(ratios) : null;
    }
  }

  public update(quality: QualidadeCaptura, timestampMs: number, photo = false): void {
    this.atualizar(quality, timestampMs, photo);
  }

  private limpar(): void {
    this.amostras = [];
    this.estimativa = null;
    this.razaoLarguraRosto = null;
    this.pronto = false;
    this.estavelConcluido = false;
    this.tempoDecorridoMs = 0;
    this.instanteInicioMs = null;
    this.linhaBaseMovimento = undefined;
    this.ultimoInstanteMs = -Infinity;
  }

  public reset(): void {
    this.limpar();
    this.qualidade = qualidadeVazia();
    this.motivoReset = null;
  }

  public canApply(valor: number, informadoManualmente: boolean): boolean {
    const boa = this.qualidade.boa || this.qualidade.good;
    return (
      boa &&
      this.estavelConcluido &&
      Number.isFinite(valor) &&
      valor >= DP_MIN_MM &&
      valor <= DP_MAX_MM &&
      (informadoManualmente || this.pronto)
    );
  }

  public obterResultado(): ResultadoCalibracaoDP {
    if (this.amostras.length === 0) {
      return { dpMm: null, confianca: 0, amostras: 0 };
    }

    const valores = this.amostras.map((s) => s.dp).sort((a, b) => a - b);
    const mediana = valores[Math.floor(valores.length / 2)];
    const p90 = valores[Math.floor((valores.length - 1) * 0.9)];
    const p10 = valores[Math.floor((valores.length - 1) * 0.1)];
    const spread = p90 - p10;

    let confianca = 0.2;
    if (this.amostras.length >= 20 && spread <= 2.5) {
      confianca = Math.max(0.8, Math.min(1.0, 1.0 - spread * 0.05));
    } else if (this.amostras.length >= 10 && spread <= 4.0) {
      confianca = 0.5;
    }

    return {
      dpMm: this.pronto || this.amostras.length >= 10 ? Math.round(mediana) : null,
      confianca,
      amostras: this.amostras.length,
    };
  }

  public resultado(): ResultadoCalibracaoDP {
    return this.obterResultado();
  }
}

export const CalibrationSession = CalibracaoDP;
