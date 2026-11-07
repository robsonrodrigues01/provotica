/**
 * @provotica/tryon - render/sombra-contato.ts
 *
 * Sombra da armacao sobre a pele (ponte e hastes). A luz principal ja existia; aqui
 * ela passa a seguir a armacao mantendo a mesma direcao, e o volume de sombra
 * (camera ortografica da luz) acompanha a escala para a sombra pegar a armacao inteira.
 * Regras: sem travessao e sem emoji.
 */

export interface Vetor3 {
  x: number;
  y: number;
  z: number;
}

export interface QuadroSombra {
  luz: Vetor3;
  alvo: Vetor3;
  esquerda: number;
  direita: number;
  topo: number;
  base: number;
  perto: number;
  longe: number;
}

/** Direcao da luz principal (a mesma de antes): de cima, da frente e um pouco da esquerda. */
export const DIRECAO_LUZ: Vetor3 = { x: -200, y: 400, z: 600 };
/** Meia largura da area coberta pela sombra, em mm da armacao (frente de ~140 mm mais as hastes) */
export const RAIO_SOMBRA_MM = 130;
/** Profundidade coberta pela sombra, em mm */
export const PROFUNDIDADE_SOMBRA_MM = 250;
export const OPACIDADE_SOMBRA = 0.28;

/**
 * Posiciona a luz e o volume de sombra em volta da armacao.
 * `escala` e quantos pixels da cena vale 1 mm da armacao.
 */
export function quadroDaSombra(centro: Vetor3, escala: number): QuadroSombra {
  const s = Number.isFinite(escala) && escala > 0 ? escala : 1;
  const norma = Math.hypot(DIRECAO_LUZ.x, DIRECAO_LUZ.y, DIRECAO_LUZ.z);
  const distancia = PROFUNDIDADE_SOMBRA_MM * s;
  const luz = {
    x: centro.x + (DIRECAO_LUZ.x / norma) * distancia,
    y: centro.y + (DIRECAO_LUZ.y / norma) * distancia,
    z: centro.z + (DIRECAO_LUZ.z / norma) * distancia,
  };
  const raio = RAIO_SOMBRA_MM * s;
  return {
    luz,
    alvo: { ...centro },
    esquerda: -raio,
    direita: raio,
    topo: raio,
    base: -raio,
    perto: Math.max(1, distancia - raio),
    longe: distancia + PROFUNDIDADE_SOMBRA_MM * s,
  };
}
