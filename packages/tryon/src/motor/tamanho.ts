/**
 * @provotica/tryon - motor/tamanho.ts
 *
 * Ajuste de tamanho da armacao em porcentagem com limites seguros.
 * Tamanho inicial padrao: 100%, a armacao no tamanho real do produto (os botoes sao ajuste fino).
 * Passo de ajuste: 5%.
 * Limites: 70% a 160%.
 */

export const TAMANHO_INICIAL_PERCENT = 100;
export const TAMANHO_MIN_PERCENT = 70;
export const TAMANHO_MAX_PERCENT = 160;
export const TAMANHO_PASSO_PERCENT = 5;
export const PASSO_TAMANHO_PERCENT = 5;

/**
 * Restringe o percentual de tamanho aos limites definidos (70% a 160%).
 */
export function clampTamanho(percent: number): number {
  if (!Number.isFinite(percent)) return TAMANHO_INICIAL_PERCENT;
  return Math.min(TAMANHO_MAX_PERCENT, Math.max(TAMANHO_MIN_PERCENT, Math.round(percent)));
}

/**
 * Incrementa o percentual em 5 unidades, respeitando o limite maximo de 160%.
 */
export function aumentarTamanho(percent: number): number {
  return clampTamanho(percent + TAMANHO_PASSO_PERCENT);
}

/**
 * Decrementa o percentual em 5 unidades, respeitando o limite minimo de 70%.
 */
export function diminuirTamanho(percent: number): number {
  return clampTamanho(percent - TAMANHO_PASSO_PERCENT);
}

/**
 * Restaura o percentual para o valor padrao inicial de 100%.
 */
export function restaurarTamanho(): number {
  return TAMANHO_INICIAL_PERCENT;
}

/**
 * Aplica o percentual sobre a escala base (ex: 115% de escalaBase = escalaBase * 1.15).
 */
export function aplicarTamanho(escalaBase: number, percent: number): number {
  if (!Number.isFinite(escalaBase) || escalaBase <= 0) return 0;
  return escalaBase * (clampTamanho(percent) / 100);
}

/**
 * Classe utilitaria com estado para controle do tamanho do modelo 3D.
 */
export class ControladorTamanho {
  private percentual: number = TAMANHO_INICIAL_PERCENT;

  public obter(): number {
    return this.percentual;
  }

  public definir(novoPercentual: number): number {
    this.percentual = clampTamanho(novoPercentual);
    return this.percentual;
  }

  public aumentar(): number {
    this.percentual = aumentarTamanho(this.percentual);
    return this.percentual;
  }

  public diminuir(): number {
    this.percentual = diminuirTamanho(this.percentual);
    return this.percentual;
  }

  public restaurar(): number {
    this.percentual = restaurarTamanho();
    return this.percentual;
  }

  public aplicar(escalaBase: number): number {
    return aplicarTamanho(escalaBase, this.percentual);
  }
}
