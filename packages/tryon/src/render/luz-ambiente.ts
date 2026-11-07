/**
 * @provotica/tryon - render/luz-ambiente.ts
 *
 * Mede a luz do quadro da camera (ou da foto) e ajusta a iluminacao das armacoes
 * para que elas nao pareçam coladas: mais escuras em ambiente escuro, com a
 * mesma tonalidade quente ou fria do ambiente.
 * Tudo acontece no aparelho e so le uma miniatura de poucos pixels.
 * Regras: sem travessao e sem emoji.
 */

export interface MedidaLuz {
  /** Luminancia media do quadro, de 0 a 1 */
  luminancia: number;
  /** Media de cada canal, de 0 a 1 */
  r: number;
  g: number;
  b: number;
}

export interface AjusteLuz {
  ambiente: number;
  chave: number;
  cor: [number, number, number];
}

export const LUZ_AMBIENTE_BASE = 1.6;
export const LUZ_CHAVE_BASE = 1.4;
/** Luminancia de um ambiente bem iluminado, em que o ajuste vale 1 */
export const LUMINANCIA_REFERENCIA = 0.45;
export const FATOR_MIN = 0.7;
export const FATOR_MAX = 1.2;
/** Quanto da cor do ambiente passa para a luz (0 ignora, 1 copia) */
export const FORCA_TOM = 0.35;
export const TOM_MIN = 0.85;
export const TOM_MAX = 1.15;

export const AJUSTE_NEUTRO: AjusteLuz = {
  ambiente: LUZ_AMBIENTE_BASE,
  chave: LUZ_CHAVE_BASE,
  cor: [1, 1, 1],
};

function limitar(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/**
 * Le pixels RGBA (0 a 255) e devolve a luz media. Devolve null se nao houver pixels.
 */
export function medirLuz(rgba: ArrayLike<number>): MedidaLuz | null {
  const total = Math.floor(rgba.length / 4);
  if (total <= 0) return null;

  let r = 0;
  let g = 0;
  let b = 0;
  for (let i = 0; i < total; i++) {
    r += rgba[i * 4];
    g += rgba[i * 4 + 1];
    b += rgba[i * 4 + 2];
  }
  r /= total * 255;
  g /= total * 255;
  b /= total * 255;

  return { luminancia: 0.2126 * r + 0.7152 * g + 0.0722 * b, r, g, b };
}

/**
 * Suavizacao exponencial para a luz nao piscar quando a camera ajusta a exposicao.
 */
export function suavizarLuz(anterior: MedidaLuz | null, nova: MedidaLuz, alfa = 0.2): MedidaLuz {
  if (!anterior) return nova;
  const a = limitar(alfa, 0, 1);
  const mistura = (x: number, y: number) => x + (y - x) * a;
  return {
    luminancia: mistura(anterior.luminancia, nova.luminancia),
    r: mistura(anterior.r, nova.r),
    g: mistura(anterior.g, nova.g),
    b: mistura(anterior.b, nova.b),
  };
}

/**
 * Converte a luz medida em intensidades e cor para as luzes da cena.
 */
export function ajusteDeLuz(medida: MedidaLuz): AjusteLuz {
  const fator = limitar(
    1 + (medida.luminancia - LUMINANCIA_REFERENCIA) * 0.85,
    FATOR_MIN,
    FATOR_MAX
  );

  const media = (medida.r + medida.g + medida.b) / 3;
  const tom = (canal: number): number => {
    if (media <= 0.001) return 1;
    return limitar(1 + (canal / media - 1) * FORCA_TOM, TOM_MIN, TOM_MAX);
  };

  return {
    ambiente: LUZ_AMBIENTE_BASE * fator,
    chave: LUZ_CHAVE_BASE * fator,
    cor: [tom(medida.r), tom(medida.g), tom(medida.b)],
  };
}
