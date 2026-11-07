/**
 * @provotica/tryon - render/oclusao-cabelo.ts
 *
 * Cabelo na frente da armacao. O modelo multiclasse do MediaPipe diz onde esta o
 * cabelo num recorte do rosto; aqui ficam as partes puras: recorte, mascara e a
 * zona da franja. So a franja (acima da linha dos olhos e dentro da largura do
 * rosto) cobre a frente dos oculos. Cabelo ao lado do rosto nao pode cobrir as
 * hastes, que passam por cima dele ate a orelha.
 * Tudo em coordenadas normalizadas do quadro de video (0 a 1, y para baixo).
 * Regras: sem travessao e sem emoji.
 */

/** Classe de cabelo do modelo selfie_multiclass_256x256 (0 fundo, 1 cabelo, 2 pele do corpo, 3 pele do rosto, 4 roupa, 5 outros) */
export const CLASSE_CABELO = 1;
export const TAMANHO_MASCARA = 256;

export interface CaixaNorm {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ZonaFranja {
  x0: number;
  x1: number;
  yTopo: number;
  yBase: number;
}

type Pontos = ArrayLike<number>;

const TOTAL_MINIMO = 455 * 3;

const px = (p: Pontos, i: number) => p[i * 3];
const py = (p: Pontos, i: number) => p[i * 3 + 1];

/** 255 onde a categoria e cabelo, 0 no resto. */
export function binarizarCabelo(categorias: Uint8Array): Uint8Array {
  const out = new Uint8Array(categorias.length);
  for (let i = 0; i < categorias.length; i++) out[i] = categorias[i] === CLASSE_CABELO ? 255 : 0;
  return out;
}

/**
 * Mistura a mascara nova com a anterior para o cabelo nao piscar entre quadros.
 * Sem anterior, ou com tamanho diferente, devolve a nova.
 */
export function misturarMascara(anterior: Uint8Array | null, nova: Uint8Array, alfa: number): Uint8Array {
  if (!anterior || anterior.length !== nova.length) return nova;
  const a = Math.min(1, Math.max(0, alfa));
  const out = new Uint8Array(nova.length);
  for (let i = 0; i < nova.length; i++) out[i] = Math.round(anterior[i] + (nova[i] - anterior[i]) * a);
  return out;
}

/**
 * Recorte quadrado em volta do rosto, com margem para pegar a franja e o cabelo,
 * limitado ao quadro. E o que vai para o modelo de segmentacao.
 */
export function caixaDeRecorte(pontos: Pontos, margem = 0.7): CaixaNorm | null {
  if (!pontos || pontos.length < TOTAL_MINIMO) return null;
  const largura = Math.abs(px(pontos, 454) - px(pontos, 234));
  const altura = Math.abs(py(pontos, 152) - py(pontos, 10));
  const lado = Math.max(largura, altura) * (1 + 2 * margem);
  if (!(lado > 0)) return null;

  const cx = (px(pontos, 234) + px(pontos, 454)) / 2;
  const cy = (py(pontos, 10) + py(pontos, 152)) / 2;
  const w = Math.min(1, lado);
  const h = Math.min(1, lado);
  const x = Math.min(1 - w, Math.max(0, cx - w / 2));
  const y = Math.min(1 - h, Math.max(0, cy - h / 2));
  return { x, y, w, h };
}

/**
 * Zona onde o cabelo pode ficar na frente da armacao: da testa ate a linha dos
 * olhos, um pouco alem das bordas do rosto.
 */
export function zonaDaFranja(pontos: Pontos): ZonaFranja | null {
  if (!pontos || pontos.length < TOTAL_MINIMO) return null;
  const larguraRosto = Math.abs(px(pontos, 454) - px(pontos, 234));
  if (!(larguraRosto > 0)) return null;

  const centro = px(pontos, 168);
  const linhaOlhos = (py(pontos, 33) + py(pontos, 133) + py(pontos, 362) + py(pontos, 263)) / 4;

  return {
    x0: centro - larguraRosto * 0.6,
    x1: centro + larguraRosto * 0.6,
    yTopo: Math.max(0, py(pontos, 10) - larguraRosto * 0.5),
    yBase: linhaOlhos,
  };
}
