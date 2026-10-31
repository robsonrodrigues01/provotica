import { describe, expect, it } from 'vitest';
import { lotesDeCreditos } from '../src/lotes';
import type { MovimentoCredito } from '../src/tipos';

const loja = 'loja-1';
const mov = (m: Partial<MovimentoCredito> & Pick<MovimentoCredito, 'origem' | 'tipo' | 'quantidade'>): MovimentoCredito => ({
  lojaId: loja,
  ...m,
});

describe('lotesDeCreditos', () => {
  it('mostra cada lote recebido com o que resta e a validade', () => {
    const lotes = lotesDeCreditos([
      mov({ origem: 'boas_vindas', tipo: 'boas_vindas', quantidade: 10, criadoEm: '2026-10-01', expiraEm: '2026-12-30' }),
      mov({ origem: 'pack', tipo: 'compra_pack', quantidade: 5, criadoEm: '2026-10-05', expiraEm: '2027-10-05' }),
    ]);
    expect(lotes).toEqual([
      { origem: 'boas_vindas', recebido: 10, restam: 10, criadoEm: '2026-10-01', expiraEm: '2026-12-30' },
      { origem: 'pack', recebido: 5, restam: 5, criadoEm: '2026-10-05', expiraEm: '2027-10-05' },
    ]);
  });

  it('gasta os lotes mais antigos primeiro, dentro de cada origem', () => {
    const lotes = lotesDeCreditos([
      mov({ origem: 'pack', tipo: 'compra_pack', quantidade: 5, criadoEm: '2026-10-01' }),
      mov({ origem: 'pack', tipo: 'compra_pack', quantidade: 10, criadoEm: '2026-10-10' }),
      mov({ origem: 'pack', tipo: 'consumo', quantidade: -7, criadoEm: '2026-10-12' }),
      mov({ origem: 'pack', tipo: 'devolucao', quantidade: 1, criadoEm: '2026-10-13' }),
    ]);
    expect(lotes.map((l) => l.restam)).toEqual([0, 9]);
  });

  it('conta a expiracao como saida do lote vencido', () => {
    const lotes = lotesDeCreditos([
      mov({ origem: 'boas_vindas', tipo: 'boas_vindas', quantidade: 10, criadoEm: '2026-01-01' }),
      mov({ origem: 'boas_vindas', tipo: 'consumo', quantidade: -3, criadoEm: '2026-02-01' }),
      mov({ origem: 'boas_vindas', tipo: 'expiracao', quantidade: -7, criadoEm: '2026-04-01' }),
    ]);
    expect(lotes[0].restam).toBe(0);
  });

  it('ordena do lote mais novo para o mais antigo quando pedido', () => {
    const lotes = lotesDeCreditos(
      [
        mov({ origem: 'pack', tipo: 'compra_pack', quantidade: 1, criadoEm: '2026-10-01' }),
        mov({ origem: 'boas_vindas', tipo: 'boas_vindas', quantidade: 10, criadoEm: '2026-11-01' }),
      ],
      { maisNovoPrimeiro: true },
    );
    expect(lotes.map((l) => l.origem)).toEqual(['boas_vindas', 'pack']);
  });
});
