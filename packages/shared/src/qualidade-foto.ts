// Avaliacao rapida do quadro da camera guiada, sobre uma versao pequena em tons de cinza.
// So orienta o lojista (selos "Luz ok", "Sem tremor"); quem decide se a foto serve e o motor.

export const LUZ_MINIMA = 60;
export const LUZ_MAXIMA = 215;
export const NITIDEZ_MINIMA = 60;
export const TREMOR_MAXIMO = 6;

export type EstadoLuz = 'ok' | 'escura' | 'clara';

export function luminanciaMedia(cinza: Uint8ClampedArray): number {
  if (cinza.length === 0) return 0;
  let soma = 0;
  for (let i = 0; i < cinza.length; i++) soma += cinza[i];
  return soma / cinza.length;
}

/** Variancia do laplaciano: bordas bem definidas dao valores altos, imagem borrada ou lisa, perto de zero. */
export function nitidez(cinza: Uint8ClampedArray, largura: number, altura: number): number {
  if (largura < 3 || altura < 3) return 0;
  let soma = 0;
  let somaQuadrados = 0;
  let n = 0;
  for (let y = 1; y < altura - 1; y++) {
    for (let x = 1; x < largura - 1; x++) {
      const i = y * largura + x;
      const lap = cinza[i - 1] + cinza[i + 1] + cinza[i - largura] + cinza[i + largura] - 4 * cinza[i];
      soma += lap;
      somaQuadrados += lap * lap;
      n++;
    }
  }
  const media = soma / n;
  return somaQuadrados / n - media * media;
}

/** Media da diferenca absoluta entre dois quadros do mesmo tamanho. */
export function diferencaEntreQuadros(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  const n = Math.min(a.length, b.length);
  if (n === 0) return 0;
  let soma = 0;
  for (let i = 0; i < n; i++) soma += Math.abs(a[i] - b[i]);
  return soma / n;
}

export interface QuadroAvaliado {
  luz: EstadoLuz;
  nitida: boolean;
  estavel: boolean;
  tudoCerto: boolean;
}

export function avaliarQuadro(entrada: {
  cinza: Uint8ClampedArray;
  largura: number;
  altura: number;
  anterior?: Uint8ClampedArray;
}): QuadroAvaliado {
  const brilho = luminanciaMedia(entrada.cinza);
  const luz: EstadoLuz = brilho < LUZ_MINIMA ? 'escura' : brilho > LUZ_MAXIMA ? 'clara' : 'ok';
  const nitida = nitidez(entrada.cinza, entrada.largura, entrada.altura) >= NITIDEZ_MINIMA;
  const estavel = entrada.anterior ? diferencaEntreQuadros(entrada.cinza, entrada.anterior) < TREMOR_MAXIMO : false;
  return { luz, nitida, estavel, tudoCerto: luz === 'ok' && nitida && estavel };
}
