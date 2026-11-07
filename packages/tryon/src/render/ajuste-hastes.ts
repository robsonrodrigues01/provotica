/**
 * @provotica/tryon - render/ajuste-hastes.ts
 *
 * A cada quadro, gira cada haste na dobradica ate ela encostar do lado da cabeca
 * medida do rosto: abre em cabeca larga (sem atravessar o rosto) e fecha em
 * cabeca estreita (sem ficar flutuando). Vista de cima, em mm da armacao:
 * X para fora e Z para a frente (a orelha tem Z negativo).
 * Regras: sem travessao e sem emoji.
 */

/** Haste vista de cima, de um lado, com X sempre positivo (para fora). */
export interface HasteMm {
  hingeX: number;
  hingeZ: number;
  earX: number;
  earZ: number;
}

/** Cabeca como elipse vista de cima, relativa a ponte do nariz. */
export interface CabecaMm {
  meiaLargura: number;
  meiaProfundidade: number;
  centroZ: number;
}

export const FOLGA_HASTE_MM = 3;
/** Abertura maxima (20 graus) e fechamento maximo (10 graus) em relacao ao modelo */
export const ABERTURA_MAX_RAD = 0.35;
export const FECHAMENTO_MAX_RAD = 0.17;

/** Meia largura da cabeca na profundidade z (0 fora da cabeca). */
export function larguraCabecaEm(cabeca: CabecaMm, z: number): number {
  const u = (z - cabeca.centroZ) / cabeca.meiaProfundidade;
  if (!(Math.abs(u) < 1)) return 0;
  return cabeca.meiaLargura * Math.sqrt(1 - u * u);
}

/**
 * Angulo (radianos, positivo abre) que leva a ponta da haste a encostar na
 * cabeca com folga e mantem o resto da haste por fora dela.
 */
export function anguloAberturaHaste(haste: HasteMm, cabeca: CabecaMm, folgaMm = FOLGA_HASTE_MM): number {
  const dx = haste.earX - haste.hingeX;
  const dz = haste.earZ - haste.hingeZ;
  const L = Math.hypot(dx, dz);
  const valores = [haste.hingeX, haste.hingeZ, haste.earX, haste.earZ, cabeca.meiaLargura, cabeca.meiaProfundidade, cabeca.centroZ];
  if (!(L > 0) || valores.some((v) => !Number.isFinite(v)) || !(cabeca.meiaProfundidade > 0)) return 0;

  const phi0 = Math.atan2(dx, -dz);
  // Angulo para que o ponto a fracao t da haste fique em x = alvo
  const anguloPara = (t: number, alvo: number) => {
    const s = Math.max(-1, Math.min(1, (alvo - haste.hingeX) / (t * L)));
    return Math.asin(s) - phi0;
  };

  let angulo = anguloPara(1, larguraCabecaEm(cabeca, haste.earZ) + folgaMm);
  for (let t = 0.1; t < 1; t += 0.1) {
    const largura = larguraCabecaEm(cabeca, haste.hingeZ + dz * t);
    if (largura > 0) angulo = Math.max(angulo, anguloPara(t, largura));
  }

  return Math.max(-FECHAMENTO_MAX_RAD, Math.min(ABERTURA_MAX_RAD, angulo));
}
