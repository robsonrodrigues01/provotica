import type { AncorasRosto, Ponto2D } from '../tipos';

export interface MarcoNormalizado {
  x: number;
  y: number;
  z?: number;
}

export type ListaMarcos =
  | Float32Array
  | number[]
  | Array<MarcoNormalizado>;

/**
 * Obtem a coordenada normalizada (0..1) de um marco especifico da face.
 */
export function obterCoord(marcos: ListaMarcos, indice: number): MarcoNormalizado | null {
  if (!marcos) return null;

  if (marcos instanceof Float32Array || (Array.isArray(marcos) && typeof marcos[0] === 'number')) {
    const arr = marcos as Float32Array | number[];
    const i = indice * 3;
    if (i + 1 >= arr.length) return null;
    const x = arr[i];
    const y = arr[i + 1];
    const z = arr[i + 2];
    if (typeof x !== 'number' || typeof y !== 'number') return null;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { x, y, z };
  }

  const obj = (marcos as Array<MarcoNormalizado>)[indice];
  if (!obj || !Number.isFinite(obj.x) || !Number.isFinite(obj.y)) {
    return null;
  }
  return obj;
}

/**
 * Extrai ancoras faciais em coordenadas de tela (pixels) a partir dos marcos MediaPipe.
 *
 * Indices obrigatorios:
 * - Olho anatomico direito (tela esquerda na vista padrao): 33 e 133
 * - Olho anatomico esquerdo (tela direita na vista padrao): 362 e 263
 * - Ponte do nariz: 168
 * - Bordas laterais do contorno facial: 234 e 454
 */
export function extrairAncoras(
  marcos: ListaMarcos,
  larguraImagem: number,
  alturaImagem: number,
  espelhado = false
): AncorasRosto | null {
  if (!marcos || larguraImagem <= 0 || alturaImagem <= 0) {
    return null;
  }

  const p33 = obterCoord(marcos, 33);
  const p133 = obterCoord(marcos, 133);
  const p362 = obterCoord(marcos, 362);
  const p263 = obterCoord(marcos, 263);
  const p168 = obterCoord(marcos, 168);

  if (!p33 || !p133 || !p362 || !p263 || !p168) {
    return null;
  }

  const toPx = (m: MarcoNormalizado): Ponto2D => ({
    x: m.x * larguraImagem,
    y: m.y * alturaImagem,
  });

  const px33 = toPx(p33);
  const px133 = toPx(p133);
  const px362 = toPx(p362);
  const px263 = toPx(p263);
  const ponteNariz = toPx(p168);

  // Centros oculares
  const olhoA: Ponto2D = {
    x: (px33.x + px133.x) / 2,
    y: (px33.y + px133.y) / 2,
  };

  const olhoB: Ponto2D = {
    x: (px362.x + px263.x) / 2,
    y: (px362.y + px263.y) / 2,
  };

  // Olho no menor X na tela (esquerda) e maior X (direita)
  const olhoEsquerdoTela = olhoA.x <= olhoB.x ? olhoA : olhoB;
  const olhoDireitoTela = olhoA.x <= olhoB.x ? olhoB : olhoA;

  const dx = olhoDireitoTela.x - olhoEsquerdoTela.x;
  const dy = olhoDireitoTela.y - olhoEsquerdoTela.y;
  const distanciaOlhosPx = Math.hypot(dx, dy);

  if (distanciaOlhosPx <= 0) {
    return null;
  }

  const inclinacaoRad = Math.atan2(dy, dx);

  const olhoEsquerdo = espelhado ? olhoDireitoTela : olhoEsquerdoTela;
  const olhoDireito = espelhado ? olhoEsquerdoTela : olhoDireitoTela;

  // Largura facial estimada por marcos 234 e 454 (se disponiveis)
  let larguraRostoPx = distanciaOlhosPx * 2.2;
  const p234 = obterCoord(marcos, 234);
  const p454 = obterCoord(marcos, 454);
  if (p234 && p454) {
    const px234 = toPx(p234);
    const px454 = toPx(p454);
    const largMedida = Math.hypot(px454.x - px234.x, px454.y - px234.y);
    if (largMedida > 0) {
      larguraRostoPx = largMedida;
    }
  }

  return {
    olhoEsquerdo,
    olhoDireito,
    ponteNariz,
    distanciaOlhosPx,
    larguraRostoPx,
    inclinacaoRad,
  };
}

/**
 * Verifica se os marcos centrais e oculares do rosto estao proximos demais
 * da borda da imagem (rosto cortado ou fora do enquadramento).
 */
export function rostoCortado(marcos: ListaMarcos, margem = 0.01): boolean {
  const indices = [33, 133, 362, 263, 168];
  for (const idx of indices) {
    const pt = obterCoord(marcos, idx);
    if (!pt) return true;
    if (pt.x < margem || pt.x > 1 - margem || pt.y < margem || pt.y > 1 - margem) {
      return true;
    }
  }
  return false;
}

/**
 * Calcula a area normalizada da caixa delimitadora do rosto.
 */
export function calcularAreaRosto(marcos: ListaMarcos): number {
  if (!marcos) return 0;

  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let encontrou = false;

  const total = marcos instanceof Float32Array || (Array.isArray(marcos) && typeof marcos[0] === 'number')
    ? Math.floor(marcos.length / 3)
    : (marcos as Array<MarcoNormalizado>).length;

  for (let i = 0; i < total; i++) {
    const pt = obterCoord(marcos, i);
    if (pt) {
      encontrou = true;
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
  }

  if (!encontrou) return 0;
  return Math.max(0, maxX - minX) * Math.max(0, maxY - minY);
}

/**
 * Entre uma lista de rostos detectados, seleciona o que possui a maior area aparente.
 */
export function selecionarMaiorRosto<T extends ListaMarcos>(rostos: T[]): T | null {
  if (!rostos || rostos.length === 0) return null;
  if (rostos.length === 1) return rostos[0];

  let maior: T | null = null;
  let maiorArea = -1;

  for (const rosto of rostos) {
    const area = calcularAreaRosto(rosto);
    if (area > maiorArea) {
      maiorArea = area;
      maior = rosto;
    }
  }

  return maior;
}
