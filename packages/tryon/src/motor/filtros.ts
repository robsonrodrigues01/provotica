/**
 * @provotica/tryon - motor/filtros.ts
 *
 * Filtros temporais One Euro para estabilizacao de posicao, rotacao e escala.
 * Regra tecnica inegociavel: ZERO previsao e ZERO extrapolacao de pose.
 * 3 filtros independentes:
 * - Posicao: vetor 3D com 3 filtros escalares
 * - Rotacao: quaternion com slerp e continuidade de sinal
 * - Escala: escalar com filtro One Euro
 */

import type { PoseCabeca } from '../tipos';

export interface OneEuroConfig {
  /** Frequencia minima de corte em Hz (baixa velocidade, reduz tremor estatico) */
  minCutoff: number;
  /** Coeficiente de velocidade beta (alta velocidade, reduz latencia) */
  beta: number;
  /** Frequencia de corte para o filtro de derivada em Hz */
  dCutoff: number;
}

export const LIVE_TRANSLATION_CONFIG: OneEuroConfig = { minCutoff: 3, beta: 0.04, dCutoff: 1 };
export const LIVE_ROTATION_CONFIG: OneEuroConfig = { minCutoff: 6, beta: 3, dCutoff: 1 };
export const LIVE_SCALE_CONFIG: OneEuroConfig = { minCutoff: 1.5, beta: 0.15, dCutoff: 1 };

export const CONFIG_TRANSLACAO = LIVE_TRANSLATION_CONFIG;
export const CONFIG_ROTACAO = LIVE_ROTATION_CONFIG;
export const CONFIG_ESCALA = LIVE_SCALE_CONFIG;

/**
 * Filtro 1-Euro puro (Casiez et al., 2012) para escalares.
 * Adaptativo: minimiza tremor quando o sinal esta parado e reduz latencia em movimentos rapidos.
 * ZERO extrapolacao: opera puramente por combinacao convexa da medida e do estado anterior.
 */
export class OneEuroFilter {
  private xPrev: number | null = null;
  private dxPrev = 0;
  private tPrev: number | null = null;

  constructor(
    private config: OneEuroConfig = LIVE_TRANSLATION_CONFIG,
    private isAngle = false
  ) {}

  private alpha(dt: number, cutoff: number): number {
    const tau = 1.0 / (2 * Math.PI * cutoff);
    return 1.0 / (1.0 + tau / dt);
  }

  public filter(valor: number, timestampMs: number): number {
    const t = timestampMs / 1000.0;

    if (this.xPrev === null || this.tPrev === null) {
      this.xPrev = valor;
      this.dxPrev = 0;
      this.tPrev = t;
      return valor;
    }

    const dt = t - this.tPrev;
    if (dt <= 0) {
      return this.xPrev;
    }

    let diff = valor - this.xPrev;
    if (this.isAngle) {
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      valor = this.xPrev + diff;
    }

    const dx = diff / dt;
    const aD = this.alpha(dt, this.config.dCutoff);
    const edx = aD * dx + (1.0 - aD) * this.dxPrev;

    const cutoff = this.config.minCutoff + this.config.beta * Math.abs(edx);
    const a = this.alpha(dt, cutoff);

    // Sem previsao: combinacao convexa entre a medida atual e o valor anterior
    const xFiltered = a * valor + (1.0 - a) * this.xPrev;

    this.xPrev = xFiltered;
    this.dxPrev = edx;
    this.tPrev = t;

    return xFiltered;
  }

  public reset(): void {
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrev = null;
  }
}

/**
 * Filtro de rotacao esferica para quaternions [x, y, z, w].
 * Implementa continuidade de sinal (impede salto de 180 graus por inversao de hemisferio)
 * e interpolacao esferica (SLERP) adaptativa via 1-Euro.
 * ZERO extrapolacao: slerp estrito com fator alpha in (0, 1].
 */
export class FiltroQuaternion {
  private qPrev: [number, number, number, number] | null = null;
  private dThetaPrev = 0;
  private tPrev: number | null = null;

  constructor(private config: OneEuroConfig = LIVE_ROTATION_CONFIG) {}

  private alpha(dt: number, cutoff: number): number {
    const tau = 1.0 / (2 * Math.PI * cutoff);
    return 1.0 / (1.0 + tau / dt);
  }

  public filter(
    q: [number, number, number, number],
    timestampMs: number
  ): [number, number, number, number] {
    const t = timestampMs / 1000.0;

    // Normaliza quaternion de entrada
    const lenIn = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
    let qIn: [number, number, number, number] = [
      q[0] / lenIn,
      q[1] / lenIn,
      q[2] / lenIn,
      q[3] / lenIn,
    ];

    if (this.qPrev === null || this.tPrev === null) {
      this.qPrev = qIn;
      this.dThetaPrev = 0;
      this.tPrev = t;
      return qIn;
    }

    const dt = t - this.tPrev;
    if (dt <= 0) {
      return this.qPrev;
    }

    // Continuidade de sinal: q e -q representam a mesma orientacao 3D.
    // Se o produto escalar for negativo, inverte qIn para percorrer o menor arco.
    let dot =
      qIn[0] * this.qPrev[0] +
      qIn[1] * this.qPrev[1] +
      qIn[2] * this.qPrev[2] +
      qIn[3] * this.qPrev[3];

    if (dot < 0) {
      qIn = [-qIn[0], -qIn[1], -qIn[2], -qIn[3]];
      dot = -dot;
    }

    dot = Math.min(1.0, Math.max(0.0, dot));

    // Distancia angular na esfera
    const theta = 2.0 * Math.acos(dot);
    const dTheta = theta / dt;

    const aD = this.alpha(dt, this.config.dCutoff);
    const edTheta = aD * dTheta + (1.0 - aD) * this.dThetaPrev;

    const cutoff = this.config.minCutoff + this.config.beta * Math.abs(edTheta);
    const a = this.alpha(dt, cutoff);

    // SLERP entre qPrev e qIn por fator a
    let qOut: [number, number, number, number];
    if (dot > 0.9995) {
      // Linear aproximado para angulos diminutos (evita divisao por zero)
      const x = (1.0 - a) * this.qPrev[0] + a * qIn[0];
      const y = (1.0 - a) * this.qPrev[1] + a * qIn[1];
      const z = (1.0 - a) * this.qPrev[2] + a * qIn[2];
      const w = (1.0 - a) * this.qPrev[3] + a * qIn[3];
      const norm = Math.hypot(x, y, z, w) || 1;
      qOut = [x / norm, y / norm, z / norm, w / norm];
    } else {
      const theta0 = Math.acos(dot);
      const sinTheta0 = Math.sin(theta0);
      const s0 = Math.sin((1.0 - a) * theta0) / sinTheta0;
      const s1 = Math.sin(a * theta0) / sinTheta0;

      const x = s0 * this.qPrev[0] + s1 * qIn[0];
      const y = s0 * this.qPrev[1] + s1 * qIn[1];
      const z = s0 * this.qPrev[2] + s1 * qIn[2];
      const w = s0 * this.qPrev[3] + s1 * qIn[3];
      const norm = Math.hypot(x, y, z, w) || 1;
      qOut = [x / norm, y / norm, z / norm, w / norm];
    }

    this.qPrev = qOut;
    this.dThetaPrev = edTheta;
    this.tPrev = t;

    return qOut;
  }

  public reset(): void {
    this.qPrev = null;
    this.dThetaPrev = 0;
    this.tPrev = null;
  }
}

/**
 * Filtro de pose completo para provador virtual.
 * Possui 3 filtros TOTALMENTE INDEPENDENTES:
 * 1. Posicao: 3 filtros OneEuro escalares para X, Y e Z
 * 2. Rotacao: FiltroQuaternion com continuidade de sinal e SLERP
 * 3. Escala: 1 filtro OneEuro escalar
 *
 * PROIBIDO prever movimento: nao ha extrapolacao, velocidade somada ou antecipacao.
 */
export class FiltroPose {
  private filtroX: OneEuroFilter;
  private filtroY: OneEuroFilter;
  private filtroZ: OneEuroFilter;
  private filtroRotacao: FiltroQuaternion;
  private filtroEscala: OneEuroFilter;

  constructor(
    configTranslacao: OneEuroConfig = LIVE_TRANSLATION_CONFIG,
    configRotacao: OneEuroConfig = LIVE_ROTATION_CONFIG,
    configEscala: OneEuroConfig = LIVE_SCALE_CONFIG
  ) {
    this.filtroX = new OneEuroFilter(configTranslacao, false);
    this.filtroY = new OneEuroFilter(configTranslacao, false);
    this.filtroZ = new OneEuroFilter(configTranslacao, false);
    this.filtroRotacao = new FiltroQuaternion(configRotacao);
    this.filtroEscala = new OneEuroFilter(configEscala, false);
  }

  public filtrar(poseBruta: PoseCabeca): PoseCabeca {
    const t = poseBruta.instanteMs;

    // 1. Translacao (vetor)
    const posX = this.filtroX.filter(poseBruta.posicao[0], t);
    const posY = this.filtroY.filter(poseBruta.posicao[1], t);
    const posZ = this.filtroZ.filter(poseBruta.posicao[2], t);

    // 2. Rotacao (quaternion com slerp e continuidade de sinal)
    const rotacao = this.filtroRotacao.filter(poseBruta.rotacao, t);

    // 3. Escala (escalar)
    const escala = this.filtroEscala.filter(poseBruta.escala, t);

    return {
      posicao: [posX, posY, posZ],
      rotacao,
      escala,
      instanteMs: t,
    };
  }

  public reset(): void {
    this.filtroX.reset();
    this.filtroY.reset();
    this.filtroZ.reset();
    this.filtroRotacao.reset();
    this.filtroEscala.reset();
  }
}
