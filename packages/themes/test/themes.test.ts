import { describe, it, expect } from 'vitest';
import { tokens, contrasteWcag, ajustarCorPrincipal } from '../src/index.js';

describe('tokens', () => {
  it('deve exportar as cores de marca e configuracoes corretas', () => {
    expect(tokens.brand.cobalt).toBe('#002BFD');
    expect(tokens.brand.lime).toBe('#E5FF00');
    expect(tokens.brand.paper).toBe('#FAFAF6');
    expect(tokens.brand.ink).toBe('#11131B');
    expect(tokens.radius.control).toBe(12);
    expect(tokens.spacing).toHaveLength(9);
  });
});

describe('contrasteWcag', () => {
  it('deve calcular contrastes oficiais documentados no sistema de cores', () => {
    // #FAFAF6 sobre #002BFD = ~7.26
    const c1 = contrasteWcag('#FAFAF6', '#002BFD');
    expect(c1).toBeCloseTo(7.26, 1);

    // #E5FF00 sobre #002BFD = ~6.74
    const c2 = contrasteWcag('#E5FF00', '#002BFD');
    expect(c2).toBeCloseTo(6.74, 1);

    // #11131B sobre #E5FF00 = ~16.45
    const c3 = contrasteWcag('#11131B', '#E5FF00');
    expect(c3).toBeCloseTo(16.45, 1);

    // #11131B sobre #FAFAF6 = ~17.72
    const c4 = contrasteWcag('#11131B', '#FAFAF6');
    expect(c4).toBeCloseTo(17.72, 1);

    // #595F70 sobre #FAFAF6 = ~6.09
    const c5 = contrasteWcag('#595F70', '#FAFAF6');
    expect(c5).toBeCloseTo(6.09, 1);

    // #E5FF00 sobre #FAFAF6 = ~1.08 (contraste insuficiente)
    const c6 = contrasteWcag('#E5FF00', '#FAFAF6');
    expect(c6).toBeCloseTo(1.08, 1);

    // #002BFD sobre #12151E = ~2.40 (contraste insuficiente)
    const c7 = contrasteWcag('#002BFD', '#12151E');
    expect(c7).toBeCloseTo(2.40, 1);
  });

  it('deve ser comutativo (ordem dos parametros nao altera o resultado)', () => {
    const r1 = contrasteWcag('#002BFD', '#FAFAF6');
    const r2 = contrasteWcag('#FAFAF6', '#002BFD');
    expect(r1).toBe(r2);
  });

  it('deve aceitar hex curto de 3 caracteres', () => {
    const c = contrasteWcag('#FFF', '#000');
    expect(c).toBeCloseTo(21, 0);
  });

  it('deve disparar erro para hex invalido', () => {
    expect(() => contrasteWcag('invalido', '#FFF')).toThrow();
  });
});

describe('ajustarCorPrincipal', () => {
  it('nao deve alterar cor quando contraste ja for >= 4.5', () => {
    // Cobalto sobre papel ja tem ~7.26
    const res = ajustarCorPrincipal('#002BFD', '#FAFAF6');
    expect(res.ajustada).toBe(false);
    expect(res.cor).toBe('#002BFD');
    expect(res.aviso).toBeUndefined();
  });

  it('deve escurecer cor clara sobre fundo claro para alcancar AA 4.5', () => {
    // Lima (#E5FF00) sobre Papel (#FAFAF6) tem contraste de ~1.08
    const res = ajustarCorPrincipal('#E5FF00', '#FAFAF6');
    expect(res.ajustada).toBe(true);
    expect(res.aviso).toBeDefined();

    const novoContraste = contrasteWcag(res.cor, '#FAFAF6');
    expect(novoContraste).toBeGreaterThanOrEqual(4.5);
  });

  it('deve clarear cor escura sobre fundo escuro para alcancar AA 4.5', () => {
    // Cobalto (#002BFD) sobre Noite (#12151E) tem contraste de ~2.40
    const res = ajustarCorPrincipal('#002BFD', '#12151E');
    expect(res.ajustada).toBe(true);
    expect(res.aviso).toBeDefined();

    const novoContraste = contrasteWcag(res.cor, '#12151E');
    expect(novoContraste).toBeGreaterThanOrEqual(4.5);
  });

  it('deve ajustar contraste no limiar próximo como #737A8C sobre papel', () => {
    // #737A8C sobre #FAFAF6 tem ~4.10 (< 4.5)
    const res = ajustarCorPrincipal('#737A8C', '#FAFAF6');
    expect(res.ajustada).toBe(true);
    const novoContraste = contrasteWcag(res.cor, '#FAFAF6');
    expect(novoContraste).toBeGreaterThanOrEqual(4.5);
  });
});
