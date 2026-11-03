/**
 * @provotica/tryon - render/avisos-qualidade.ts
 *
 * Decide quando orientar a pessoa: pouca luz, luz forte demais, rosto longe ou
 * perto demais da camera. O aviso so aparece depois de varios quadros seguidos
 * com o mesmo problema e so some depois de varios quadros bons, para nao piscar.
 * Regras: sem travessao e sem emoji.
 */

export type CodigoAvisoQualidade = 'pouca_luz' | 'muita_luz' | 'rosto_longe' | 'rosto_perto';

export const AVISOS_QUALIDADE: Record<CodigoAvisoQualidade, string> = {
  pouca_luz: 'Está escuro. Vá para um lugar com mais luz, de frente para a janela ou uma lâmpada.',
  muita_luz: 'A luz está forte demais. Evite ficar de costas para a janela ou sob sol direto.',
  rosto_longe: 'Aproxime o rosto da câmera.',
  rosto_perto: 'Afaste um pouco o rosto da câmera.',
};

export const LUMINANCIA_POUCA = 0.18;
export const LUMINANCIA_MUITA = 0.88;
/** Largura do rosto (bordas 234 e 454) em fracao da largura do quadro */
export const LARGURA_ROSTO_MIN = 0.2;
export const LARGURA_ROSTO_MAX = 0.75;

export interface MedidasQualidade {
  /** Luminancia media do quadro, de 0 a 1, ou null se ainda nao medida */
  luminancia: number | null;
  /** Largura do rosto em fracao do quadro, ou null se nao houver rosto */
  larguraRosto: number | null;
}

/**
 * Classifica uma unica leitura. Devolve o problema mais importante, ou null.
 * Distancia vem antes de luz: com o rosto fora de posicao a luz medida engana.
 */
export function classificarQualidade(m: MedidasQualidade): CodigoAvisoQualidade | null {
  if (m.larguraRosto !== null) {
    if (m.larguraRosto < LARGURA_ROSTO_MIN) return 'rosto_longe';
    if (m.larguraRosto > LARGURA_ROSTO_MAX) return 'rosto_perto';
  }
  if (m.luminancia !== null) {
    if (m.luminancia < LUMINANCIA_POUCA) return 'pouca_luz';
    if (m.luminancia > LUMINANCIA_MUITA) return 'muita_luz';
  }
  return null;
}

/** Largura do rosto a partir dos 478 pontos (x,y,z normalizados). */
export function larguraDoRosto(pontos: ArrayLike<number>): number | null {
  if (pontos.length < 455 * 3) return null;
  return Math.abs(pontos[454 * 3] - pontos[234 * 3]);
}

/**
 * Filtro com histerese: confirma o problema depois de `quadrosParaMostrar`
 * leituras iguais e o libera depois de `quadrosParaLimpar` leituras sem problema.
 */
export class AvisadorQualidade {
  private atual: CodigoAvisoQualidade | null = null;
  private candidato: CodigoAvisoQualidade | null = null;
  private contagem = 0;

  constructor(
    private readonly quadrosParaMostrar = 8,
    private readonly quadrosParaLimpar = 15
  ) {}

  public atualizar(m: MedidasQualidade): CodigoAvisoQualidade | null {
    const leitura = classificarQualidade(m);

    if (leitura === this.candidato) {
      this.contagem += 1;
    } else {
      this.candidato = leitura;
      this.contagem = 1;
    }

    if (this.candidato === null) {
      if (this.contagem >= this.quadrosParaLimpar) this.atual = null;
    } else if (this.contagem >= this.quadrosParaMostrar) {
      this.atual = this.candidato;
    }
    return this.atual;
  }

  public reiniciar(): void {
    this.atual = null;
    this.candidato = null;
    this.contagem = 0;
  }
}
