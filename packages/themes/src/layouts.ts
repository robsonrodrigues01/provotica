import { contrasteWcag } from './index';

export type LayoutId =
  | 'classico'
  | 'moderno'
  | 'minimalista'
  | 'lista'
  | 'vitrine'
  | 'escuro'
  | 'revista'
  | 'compacto'
  | 'galeria'
  | 'faixa';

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
  {
    id: 'lista',
    nome: 'Lista',
    descricao:
      'Uma coluna: foto à esquerda e texto à direita em cada linha, ótimo para comparar armações.',
    colunas: {
      celular: 1,
      tablet: 1,
      desktop: 2,
    },
    estiloCard: 'linha',
  },
  {
    id: 'vitrine',
    nome: 'Vitrine',
    descricao:
      'O primeiro modelo em destaque, largo, e os demais em grade logo abaixo.',
    colunas: {
      celular: 2,
      tablet: 3,
      desktop: 4,
    },
    estiloCard: 'destaque',
  },
  {
    id: 'escuro',
    nome: 'Escuro',
    descricao:
      'Fundo escuro elegante com cartões em tom mais claro; a cor da loja realça botões e títulos.',
    colunas: {
      celular: 2,
      tablet: 3,
      desktop: 4,
    },
    estiloCard: 'escuro',
  },
  {
    id: 'revista',
    nome: 'Revista',
    descricao:
      'Estilo editorial: títulos grandes com serifa, cartões em proporção alta e muito espaço.',
    colunas: {
      celular: 2,
      tablet: 3,
      desktop: 3,
    },
    estiloCard: 'editorial',
  },
  {
    id: 'compacto',
    nome: 'Compacto',
    descricao:
      'Cartões pequenos e densos para lojas com muitos modelos; mais armações por tela.',
    colunas: {
      celular: 2,
      tablet: 4,
      desktop: 5,
    },
    estiloCard: 'denso',
  },
  {
    id: 'galeria',
    nome: 'Galeria',
    descricao:
      'Foco total nas fotos: imagem grande e texto discreto sob a foto, grade irregular.',
    colunas: {
      celular: 2,
      tablet: 3,
      desktop: 4,
    },
    estiloCard: 'galeria',
  },
  {
    id: 'faixa',
    nome: 'Faixa',
    descricao:
      'No celular, os modelos correm em faixa horizontal; no desktop viram grade de 4 colunas.',
    colunas: {
      celular: 2,
      tablet: 3,
      desktop: 4,
    },
    estiloCard: 'faixa',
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
