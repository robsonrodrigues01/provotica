import { describe, expect, it } from 'vitest';
import { FOLGA_ARO_MM, LARGURA_FRENTE_PADRAO_MM, larguraDaFrenteMm } from '../src/cadastro-guiado';

describe('larguraDaFrenteMm', () => {
  it('soma duas lentes, a ponte e a folga dos aros', () => {
    expect(larguraDaFrenteMm({ frenteMm: 52, ponteMm: 18 })).toBe(52 * 2 + 18 + FOLGA_ARO_MM);
  });

  it('armacao pequena e grande dao larguras diferentes (nao tudo 140 mm)', () => {
    const pequena = larguraDaFrenteMm({ frenteMm: 46, ponteMm: 20 })!;
    const grande = larguraDaFrenteMm({ frenteMm: 58, ponteMm: 16 })!;
    expect(grande).toBeGreaterThan(pequena + 15);
  });

  it('sem medida ou com medida impossivel devolve null', () => {
    expect(larguraDaFrenteMm({ frenteMm: null, ponteMm: 18 })).toBeNull();
    expect(larguraDaFrenteMm({ frenteMm: 52, ponteMm: null })).toBeNull();
    expect(larguraDaFrenteMm({ frenteMm: 5, ponteMm: 18 })).toBeNull();
    expect(larguraDaFrenteMm({ frenteMm: 52, ponteMm: 90 })).toBeNull();
    expect(larguraDaFrenteMm({ frenteMm: NaN, ponteMm: 18 })).toBeNull();
  });

  it('o padrao antigo continua sendo 140 mm', () => {
    expect(LARGURA_FRENTE_PADRAO_MM).toBe(140);
  });
});
