export const DP_PADRAO_MM = 63;
export const LARGURA_ARMACAO_PADRAO_MM = 140;

export interface ResultadoEscala {
  pxPorMm: number;
  larguraPx: number;
}

/**
 * Calcula a escala em pixels e proporcao px/mm com base na distancia entre os olhos
 * e na largura fisica da armacao em milimetros.
 *
 * @param distanciaOlhosPx Distancia entre os olhos em pixels da imagem.
 * @param larguraArmacaoMm Largura total da armacao em mm (padrao 140 mm).
 * @param dpMm Distancia interpupilar em mm (padrao 63 mm).
 * @param yawRad Angulo de guinada em radianos (compensa reducao aparente ao girar a cabeca).
 */
export function escalaInicial(
  distanciaOlhosPx: number,
  larguraArmacaoMm: number = LARGURA_ARMACAO_PADRAO_MM,
  dpMm: number = DP_PADRAO_MM,
  yawRad = 0
): ResultadoEscala {
  if (
    !Number.isFinite(distanciaOlhosPx) ||
    !Number.isFinite(yawRad) ||
    distanciaOlhosPx <= 0 ||
    dpMm <= 0 ||
    larguraArmacaoMm <= 0
  ) {
    return {
      pxPorMm: 0,
      larguraPx: 0,
    };
  }

  // Acima de 60 graus a correcao 2D cresce rapido demais; limita o fator a 2.0.
  const yawCorrection = Math.min(2, 1 / Math.max(Math.abs(Math.cos(yawRad)), 0.5));
  const pxPorMm = (distanciaOlhosPx * yawCorrection) / dpMm;
  const larguraPx = larguraArmacaoMm * pxPorMm;

  return {
    pxPorMm,
    larguraPx,
  };
}

/**
 * Converte milimetros para pixels dada uma densidade px/mm.
 */
export function mmParaPx(mm: number, pxPorMm: number): number {
  if (pxPorMm <= 0 || mm <= 0 || !Number.isFinite(mm) || !Number.isFinite(pxPorMm)) return 0;
  return mm * pxPorMm;
}

/**
 * Converte pixels para milimetros dada uma densidade px/mm.
 */
export function pxParaMm(px: number, pxPorMm: number): number {
  if (pxPorMm <= 0 || px <= 0 || !Number.isFinite(px) || !Number.isFinite(pxPorMm)) return 0;
  return px / pxPorMm;
}

/**
 * Calcula um fator de escala proporcional a largura do contorno facial
 * em relacao a distancia entre os olhos.
 */
export function escalaProporcionalRosto(
  proporcaoRostoOlhos: number | null,
  larguraArmacaoMm: number = LARGURA_ARMACAO_PADRAO_MM
): number {
  if (proporcaoRostoOlhos === null || !Number.isFinite(proporcaoRostoOlhos)) {
    return 0.8;
  }
  const escala = (DP_PADRAO_MM * proporcaoRostoOlhos * 0.94) / larguraArmacaoMm;
  return Math.max(0.55, Math.min(1.1, escala));
}

/**
 * Aplica um percentual de tamanho (ex: 115%) sobre a escala base.
 */
export function calcularEscalaComTamanho(escalaBase: number, tamanhoPercent: number): number {
  if (!Number.isFinite(escalaBase) || escalaBase <= 0) return 0;
  const fator = Math.max(0.5, Math.min(2.0, tamanhoPercent / 100));
  return escalaBase * fator;
}
