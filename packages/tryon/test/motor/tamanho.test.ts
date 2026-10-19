import { describe, it, expect } from 'vitest';
import {
  TAMANHO_INICIAL_PERCENT,
  TAMANHO_MIN_PERCENT,
  TAMANHO_MAX_PERCENT,
  TAMANHO_PASSO_PERCENT,
  clampTamanho,
  aumentarTamanho,
  diminuirTamanho,
  restaurarTamanho,
  aplicarTamanho,
  ControladorTamanho,
} from '../../src/motor/tamanho';

describe('Controle de tamanho (packages/tryon/src/motor/tamanho.ts)', () => {
  it('define valores padrao: 115% inicial, passo 5, limites 70% a 160%', () => {
    expect(TAMANHO_INICIAL_PERCENT).toBe(115);
    expect(TAMANHO_PASSO_PERCENT).toBe(5);
    expect(TAMANHO_MIN_PERCENT).toBe(70);
    expect(TAMANHO_MAX_PERCENT).toBe(160);
  });

  it('aumenta e diminui de 5 em 5 porcento', () => {
    expect(aumentarTamanho(115)).toBe(120);
    expect(aumentarTamanho(120)).toBe(125);

    expect(diminuirTamanho(115)).toBe(110);
    expect(diminuirTamanho(110)).toBe(105);
  });

  it('aplica clamp nos limites minimo de 70% e maximo de 160%', () => {
    // Limite maximo
    expect(aumentarTamanho(160)).toBe(160);
    expect(clampTamanho(180)).toBe(160);

    // Limite minimo
    expect(diminuirTamanho(70)).toBe(70);
    expect(clampTamanho(50)).toBe(70);
  });

  it('restaura para o valor padrao inicial de 115%', () => {
    expect(restaurarTamanho()).toBe(115);
  });

  it('aplica o percentual sobre a escala base', () => {
    const escalaBase = 2.0;
    expect(aplicarTamanho(escalaBase, 100)).toBeCloseTo(2.0, 5);
    expect(aplicarTamanho(escalaBase, 115)).toBeCloseTo(2.30, 5);
    expect(aplicarTamanho(escalaBase, 160)).toBeCloseTo(3.20, 5);
  });

  it('ControladorTamanho gerencia estado e operacoes corretamente', () => {
    const ctrl = new ControladorTamanho();
    expect(ctrl.obter()).toBe(115);

    expect(ctrl.aumentar()).toBe(120);
    expect(ctrl.aumentar()).toBe(125);
    expect(ctrl.diminuir()).toBe(120);

    ctrl.definir(200);
    expect(ctrl.obter()).toBe(160);

    expect(ctrl.restaurar()).toBe(115);
    expect(ctrl.obter()).toBe(115);
  });
});
