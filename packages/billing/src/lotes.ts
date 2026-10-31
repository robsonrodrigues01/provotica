import type { MovimentoCredito, OrigemCredito } from "./tipos";

export interface LoteCreditos {
  origem: OrigemCredito;
  recebido: number;
  restam: number;
  criadoEm: Date | string | null;
  expiraEm: Date | string | null;
}

function tempo(d: Date | string | null | undefined): number {
  if (!d) return 0;
  return (d instanceof Date ? d : new Date(d)).getTime();
}

/**
 * Lotes de creditos (boas-vindas e pacotes comprados) com o que resta de cada um.
 * Consumo e expiracao saem dos lotes mais antigos de cada origem; devolucao volta para eles,
 * a mesma ordem que creditos_debitar e creditos_expirar usam no banco.
 */
export function lotesDeCreditos(
  movimentos: MovimentoCredito[],
  opcoes: { maisNovoPrimeiro?: boolean } = {},
): LoteCreditos[] {
  const lotes: LoteCreditos[] = [];

  for (const origem of ["boas_vindas", "pack"] as OrigemCredito[]) {
    const daOrigem = movimentos.filter((m) => m.origem === origem);
    const entradas = daOrigem
      .filter((m) => m.tipo === "boas_vindas" || m.tipo === "compra_pack")
      .sort((a, b) => tempo(a.criadoEm) - tempo(b.criadoEm));

    let saida = daOrigem
      .filter((m) => m.tipo !== "boas_vindas" && m.tipo !== "compra_pack")
      .reduce((total, m) => total - m.quantidade, 0);

    for (const entrada of entradas) {
      const usado = Math.min(entrada.quantidade, Math.max(0, saida));
      saida -= usado;
      lotes.push({
        origem,
        recebido: entrada.quantidade,
        restam: entrada.quantidade - usado,
        criadoEm: entrada.criadoEm ?? null,
        expiraEm: entrada.expiraEm ?? null,
      });
    }
  }

  lotes.sort((a, b) => tempo(a.criadoEm) - tempo(b.criadoEm));
  return opcoes.maisNovoPrimeiro ? lotes.reverse() : lotes;
}
