import tokensData from './tokens.json' with { type: 'json' };

export const tokens = tokensData;

export type Tokens = typeof tokensData;

export interface AjusteCorResultado {
  cor: string;
  ajustada: boolean;
  aviso?: string;
}

function parseHex(hex: string): [number, number, number] {
  let clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    clean = clean.split('').map((c) => c + c).join('');
  }
  if (clean.length !== 6) {
    throw new Error(`Cor hexadecimal invalida: ${hex}`);
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    throw new Error(`Cor hexadecimal invalida: ${hex}`);
  }
  return [r, g, b];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (c: number) => {
    const clamped = Math.max(0, Math.min(255, Math.round(c)));
    return clamped.toString(16).padStart(2, '0').toUpperCase();
  };
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function srgbToLinear(c: number): number {
  const norm = c / 255;
  return norm <= 0.04045 ? norm / 12.92 : Math.pow((norm + 0.055) / 1.055, 2.4);
}

function luminanciaRelativa(rgb: [number, number, number]): number {
  const [r, g, b] = rgb;
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

export function contrasteWcag(corA: string, corB: string): number {
  const rgbA = parseHex(corA);
  const rgbB = parseHex(corB);
  const lumA = luminanciaRelativa(rgbA);
  const lumB = luminanciaRelativa(rgbB);
  const lumMax = Math.max(lumA, lumB);
  const lumMin = Math.min(lumA, lumB);
  return (lumMax + 0.05) / (lumMin + 0.05);
}

export function ajustarCorPrincipal(corHex: string, fundoHex: string): AjusteCorResultado {
  const corRgb = parseHex(corHex);
  const fundoRgb = parseHex(fundoHex);
  const contrasteAtual = contrasteWcag(corHex, fundoHex);

  if (contrasteAtual >= 4.5) {
    return {
      cor: corHex,
      ajustada: false
    };
  }

  const lumFundo = luminanciaRelativa(fundoRgb);
  const alvoEscurecer = (lumFundo + 0.05) / 4.5 - 0.05;
  const alvoClarear = (lumFundo + 0.05) * 4.5 - 0.05;

  const podeEscurecer = alvoEscurecer >= 0;
  const podeClarear = alvoClarear <= 1.0;

  const prefereEscurecer = lumFundo >= 0.179;
  const direcao: 'escurecer' | 'clarear' =
    (prefereEscurecer && podeEscurecer) || !podeClarear ? 'escurecer' : 'clarear';

  let low = 0.0;
  let high = 1.0;
  let melhorRgb = [...corRgb] as [number, number, number];

  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    const cand: [number, number, number] =
      direcao === 'escurecer'
        ? [corRgb[0] * (1 - mid), corRgb[1] * (1 - mid), corRgb[2] * (1 - mid)]
        : [
            corRgb[0] + (255 - corRgb[0]) * mid,
            corRgb[1] + (255 - corRgb[1]) * mid,
            corRgb[2] + (255 - corRgb[2]) * mid
          ];

    const lumCand = luminanciaRelativa(cand);
    const lumMax = Math.max(lumCand, lumFundo);
    const lumMin = Math.min(lumCand, lumFundo);
    const cRatio = (lumMax + 0.05) / (lumMin + 0.05);

    if (cRatio >= 4.5) {
      melhorRgb = cand;
      high = mid;
    } else {
      low = mid;
    }
  }

  const finalRgb: [number, number, number] = [
    Math.round(melhorRgb[0]),
    Math.round(melhorRgb[1]),
    Math.round(melhorRgb[2])
  ];

  while (contrasteWcag(rgbToHex(...finalRgb), fundoHex) < 4.5) {
    if (direcao === 'escurecer') {
      finalRgb[0] = Math.max(0, finalRgb[0] - 1);
      finalRgb[1] = Math.max(0, finalRgb[1] - 1);
      finalRgb[2] = Math.max(0, finalRgb[2] - 1);
    } else {
      finalRgb[0] = Math.min(255, finalRgb[0] + 1);
      finalRgb[1] = Math.min(255, finalRgb[1] + 1);
      finalRgb[2] = Math.min(255, finalRgb[2] + 1);
    }
  }

  const corAjustadaHex = rgbToHex(...finalRgb);
  const acaoDesc = direcao === 'escurecer' ? 'escurecida' : 'clareada';

  return {
    cor: corAjustadaHex,
    ajustada: true,
    aviso: `Cor ${acaoDesc} para ${corAjustadaHex} para atingir contraste minimo WCAG AA de 4.5:1 com o fundo ${fundoHex}.`
  };
}

export * from './layouts.js';

