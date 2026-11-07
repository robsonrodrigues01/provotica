/**
 * @provotica/tryon - render/rosto-na-cena.ts
 *
 * Unico lugar que converte um ponto do MediaPipe (x, y, z normalizados) para a
 * cena 3D: X em pixels da tela, Y para cima e Z para a camera. O espelhamento
 * (camera de selfie) e aplicado aqui, igual ao do video de fundo, para que a
 * armacao, o elipsoide e a malha do rosto fiquem em cima do rosto do video.
 * Regras: sem travessao e sem emoji.
 */

import { BRIDGE_INDEX } from './oclusor';
import { calculateOccluderDimensions, type DimensoesOclusor } from './layout';
import { DP_PADRAO_MM } from '../motor/escala';

export interface VistaCena {
  /** Largura e altura do canvas em pixels */
  largura: number;
  altura: number;
  /** Largura e altura do video depois do enquadramento (cover) */
  gw: number;
  gh: number;
  espelhado: boolean;
}

/**
 * Ponto do MediaPipe na cena. O z do MediaPipe cresce para longe da camera e
 * usa a mesma escala do x, por isso vira -z * gw.
 */
export function pontoNaCena(x: number, y: number, z: number, vista: VistaCena): { x: number; y: number; z: number } {
  const dx = (x - 0.5) * vista.gw;
  return {
    x: vista.largura / 2 + (vista.espelhado ? -dx : dx),
    y: -vista.altura / 2 + (0.5 - y) * vista.gh,
    z: -(z || 0) * vista.gw,
  };
}

/**
 * Todos os pontos do rosto na cena, relativos a ponte do nariz (indice 168).
 * Devolve null se nao houver a ponte.
 */
export function rostoRelativoNaCena(pontos: ArrayLike<number>, vista: VistaCena): Float32Array | null {
  const total = Math.floor(pontos.length / 3);
  if (total <= BRIDGE_INDEX) return null;

  const ponte = pontoNaCena(pontos[BRIDGE_INDEX * 3], pontos[BRIDGE_INDEX * 3 + 1], pontos[BRIDGE_INDEX * 3 + 2], vista);
  const rel = new Float32Array(total * 3);
  for (let i = 0; i < total; i++) {
    const p = pontoNaCena(pontos[i * 3], pontos[i * 3 + 1], pontos[i * 3 + 2], vista);
    rel[i * 3] = p.x - ponte.x;
    rel[i * 3 + 1] = p.y - ponte.y;
    rel[i * 3 + 2] = p.z - ponte.z;
  }
  return rel;
}

/**
 * Largura do rosto entre as bordas 234 e 454, em 3D: nao encolhe quando a cabeca gira.
 */
export function larguraRostoNaCena(rel: Float32Array | null): number | null {
  if (!rel || rel.length < 455 * 3) return null;
  const d = Math.hypot(
    rel[454 * 3] - rel[234 * 3],
    rel[454 * 3 + 1] - rel[234 * 3 + 1],
    rel[454 * 3 + 2] - rel[234 * 3 + 2]
  );
  return d > 0 ? d : null;
}

/**
 * Elipsoide da cabeca medido do proprio rosto. Recebe so o px/mm do rosto, sem o
 * tamanho escolhido da armacao: aumentar a armacao nao pode aumentar a cabeca.
 */
export function cabecaNaCena(pxPorMmRosto: number, rel: Float32Array | null): DimensoesOclusor {
  return calculateOccluderDimensions(pxPorMmRosto * DP_PADRAO_MM, larguraRostoNaCena(rel) ?? undefined);
}
