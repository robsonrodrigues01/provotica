import { contrasteWcag } from './index.js';

export type LayoutId = 'classico' | 'moderno' | 'minimalista';

export interface ColunasLayout {
  celular: number;
  tablet: number;
  desktop: number;
}

export interface LayoutVisual {
  id: LayoutId;
  nome: string;
  descricao: string;
  colunas: ColunasLayout;
  estiloCard: string;
}

export const LAYOUTS_VISUAIS: readonly LayoutVisual[] = [
  {
    id: 'classico',
    nome: 'Clássico',
    descricao:
      'Grade de cartões arredondados com fundo suave na imagem, 2 colunas no celular e 3 a 4 no desktop, o mais próximo da referência.',
    colunas: {
      celular: 2,
      tablet: 3,
      desktop: 4,
    },
    estiloCard: 'arredondado',
  },
  {
    id: 'moderno',
    nome: 'Moderno',
    descricao:
      'Imagens grandes quase sem borda, textos sobrepostos em faixa na base do cartão, títulos em Outfit, 1 coluna larga em telas muito pequenas (menos de 360 px) e 2 colunas depois, 3 no desktop, destaque forte na cor da loja.',
    colunas: {
      celular: 2,
      tablet: 2,
      desktop: 3,
    },
    estiloCard: 'sobreposto',
  },
  {
    id: 'minimalista',
    nome: 'Minimalista',
    descricao:
      'Fundo limpo, cartões sem borda nem sombra, só imagem e texto fino alinhado à esquerda, linhas finas separando, muito respiro, 2 colunas no celular e 4 no desktop.',
    colunas: {
      celular: 2,
      tablet: 3,
      desktop: 4,
    },
    estiloCard: 'minimalista',
  },
] as const;

export function obterLayoutVisual(id?: string | null): LayoutVisual {
  if (!id) {
    return LAYOUTS_VISUAIS[0];
  }
  const encontrado = LAYOUTS_VISUAIS.find((layout) => layout.id === id);
  return encontrado ?? LAYOUTS_VISUAIS[0];
}

export function corTextoSobre(corHex: string): '#11131B' | '#FAFAF6' {
  const contrasteInk = contrasteWcag(corHex, '#11131B');
  const contrastePaper = contrasteWcag(corHex, '#FAFAF6');
  return contrasteInk >= contrastePaper ? '#11131B' : '#FAFAF6';
}
