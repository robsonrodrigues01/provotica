// Regras do cadastro guiado de armacao: as 5 fotos da camera, a ficha minima e o estado do cadastro.
// O motor 3D so recebe 5 fotos, frente/ponte/haste em mm e o material; cores e lente vem da IA.

export const POSICOES_FOTO = ['frente', 'lateral_esquerda', 'lateral_direita', 'tras', 'cima'] as const;
export type PosicaoFoto = (typeof POSICOES_FOTO)[number];

export const ROTULO_POSICAO: Record<PosicaoFoto, string> = {
  frente: 'Frente',
  lateral_esquerda: 'Lateral esquerda',
  lateral_direita: 'Lateral direita',
  tras: 'Trás',
  cima: 'De cima',
};

export const INSTRUCAO_POSICAO: Record<PosicaoFoto, string> = {
  frente: 'Coloque a armação de frente, no centro, encostada na linha da folha',
  lateral_esquerda: 'Vire a armação de lado, com a frente à esquerda da foto',
  lateral_direita: 'Vire a armação para o outro lado, com a frente à direita da foto',
  tras: 'Vire a armação para mostrar a parte de trás, com as hastes abertas',
  cima: 'Fotografe a armação de cima, com as hastes abertas',
};

export const MATERIAIS = ['acetato', 'metal', 'titanio', 'nylon', 'misto'] as const;
export type MaterialArmacao = (typeof MATERIAIS)[number];

export const STATUS_CADASTRO = ['rascunho', 'fotos_ok', 'gerando', 'refazer_foto', 'pronta', 'publicada'] as const;
export type StatusCadastro = (typeof STATUS_CADASTRO)[number];

export type EstadoGeracao = 'gerando' | 'pronta' | 'falhou';

export function posicoesFaltando(capturadas: readonly string[]): PosicaoFoto[] {
  return POSICOES_FOTO.filter((p) => !capturadas.includes(p));
}

export function proximaPosicao(capturadas: readonly string[]): PosicaoFoto | null {
  return posicoesFaltando(capturadas)[0] ?? null;
}

export function fotosCompletas(capturadas: readonly string[]): boolean {
  return posicoesFaltando(capturadas).length === 0;
}

export interface Medidas {
  frenteMm: number;
  ponteMm: number;
  hasteMm: number;
}

/** Le "52□18 140", "52-18-140" ou "52 [] 18 145": lente, ponte e haste em milimetros. */
export function interpretarMedidas(texto: string): Medidas | null {
  const numeros = texto.match(/\d{2,3}/g);
  if (!numeros || numeros.length < 3) return null;
  const [frenteMm, ponteMm, hasteMm] = numeros.slice(0, 3).map(Number);
  return { frenteMm, ponteMm, hasteMm };
}

/** Largura que o provador usava para toda armacao antes de ler a medida do cadastro */
export const LARGURA_FRENTE_PADRAO_MM = 140;
/** Estimativa do que os aros e as pontas somam alem de duas lentes e da ponte */
export const FOLGA_ARO_MM = 10;

/**
 * Largura total da frente da armacao, em mm, a partir da gravura da haste
 * (lente e ponte). E uma estimativa: duas lentes, a ponte e a folga dos aros.
 * Devolve null se faltar medida ou ela for impossivel; quem chama usa o padrao.
 */
export function larguraDaFrenteMm(m: { frenteMm: number | null; ponteMm: number | null }): number | null {
  const { frenteMm, ponteMm } = m;
  if (frenteMm === null || ponteMm === null || !Number.isFinite(frenteMm) || !Number.isFinite(ponteMm)) return null;
  if (frenteMm < 30 || frenteMm > 70 || ponteMm < 8 || ponteMm > 30) return null;
  return frenteMm * 2 + ponteMm + FOLGA_ARO_MM;
}

export interface FichaGuiada {
  marca?: string;
  modelo?: string;
  material?: string;
  frenteMm?: number;
  ponteMm?: number;
  hasteMm?: number;
  precoCentavos?: number | null;
}

export type ErrosFicha = Partial<Record<keyof FichaGuiada, string>>;

const LIMITES_MM = {
  frenteMm: { min: 30, max: 70, rotulo: 'A largura da lente' },
  ponteMm: { min: 8, max: 30, rotulo: 'A ponte' },
  hasteMm: { min: 90, max: 170, rotulo: 'A haste' },
} as const;

export function validarFichaGuiada(ficha: FichaGuiada): { ok: boolean; erros: ErrosFicha } {
  const erros: ErrosFicha = {};

  if (!ficha.marca?.trim()) erros.marca = 'Informe a marca.';
  if (!ficha.modelo?.trim()) erros.modelo = 'Informe o modelo ou a referência.';

  if (!ficha.material) {
    erros.material = 'Escolha o material.';
  } else if (!(MATERIAIS as readonly string[]).includes(ficha.material)) {
    erros.material = 'Material desconhecido.';
  }

  for (const campo of ['frenteMm', 'ponteMm', 'hasteMm'] as const) {
    const valor = ficha[campo];
    const { min, max, rotulo } = LIMITES_MM[campo];
    if (valor === undefined || valor === null || Number.isNaN(valor)) {
      erros[campo] = `${rotulo} é obrigatória.`;
    } else if (valor < min || valor > max) {
      erros[campo] = `${rotulo} fica entre ${min} e ${max} mm.`;
    }
  }

  if (ficha.precoCentavos !== undefined && ficha.precoCentavos !== null && ficha.precoCentavos < 0) {
    erros.precoCentavos = 'O preço não pode ser negativo.';
  }

  return { ok: Object.keys(erros).length === 0, erros };
}

/** Para salvar a ficha no meio do caminho: so confere os campos que ja vieram. */
export function validarFichaParcial(ficha: FichaGuiada): { ok: boolean; erros: ErrosFicha } {
  const { erros } = validarFichaGuiada(ficha);
  const presentes = (Object.keys(ficha) as (keyof FichaGuiada)[]).filter((k) => {
    const v = ficha[k];
    return v !== undefined && v !== null && v !== '';
  });
  const filtrados = Object.fromEntries(Object.entries(erros).filter(([k]) => presentes.includes(k as keyof FichaGuiada)));
  return { ok: Object.keys(filtrados).length === 0, erros: filtrados as ErrosFicha };
}

export interface EntradaStatus {
  fotos: readonly string[];
  fichaOk: boolean;
  geracao: EstadoGeracao | null;
  publicado: boolean;
}

export function statusDoCadastro({ fotos, fichaOk, geracao, publicado }: EntradaStatus): StatusCadastro {
  if (geracao === 'gerando') return 'gerando';
  if (geracao === 'falhou') return 'refazer_foto';
  if (geracao === 'pronta') return publicado ? 'publicada' : 'pronta';
  return fotosCompletas(fotos) && fichaOk ? 'fotos_ok' : 'rascunho';
}
