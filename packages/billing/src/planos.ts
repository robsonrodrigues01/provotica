import type { PlanoId } from "./tipos";
export type { PlanoId };

export interface Plano {
  id: PlanoId;
  nome: string;
  precoCentavos: number;
  limiteArmacoes: number | null;
  creditosInclusos: number;
  permiteVariasLojas: boolean;
}

export const PLANOS: Record<string, Plano> = {
  essencial: {
    id: "essencial",
    nome: "Essencial",
    precoCentavos: 19900,
    limiteArmacoes: 20,
    creditosInclusos: 20,
    permiteVariasLojas: false,
  },
  profissional: {
    id: "profissional",
    nome: "Profissional",
    precoCentavos: 29900,
    limiteArmacoes: 60,
    creditosInclusos: 60,
    permiteVariasLojas: false,
  },
  rede: {
    id: "rede",
    nome: "Rede",
    precoCentavos: 49900,
    limiteArmacoes: 150,
    creditosInclusos: 150,
    permiteVariasLojas: true,
  },
  ilimitado: {
    id: "ilimitado",
    nome: "Ilimitado",
    precoCentavos: 79900,
    limiteArmacoes: null,
    creditosInclusos: 200,
    permiteVariasLojas: true,
  },
};

export interface PackCreditos {
  quantidade: number;
  precoCentavos: number;
}

export const PACKS_CREDITOS: Record<number, number> = {
  1: 990,
  5: 4703,
  10: 8910,
  20: 16830,
  50: 39600,
  100: 74250,
};

export const LISTA_PACKS_CREDITOS: PackCreditos[] = [
  { quantidade: 1, precoCentavos: 990 },
  { quantidade: 5, precoCentavos: 4703 },
  { quantidade: 10, precoCentavos: 8910 },
  { quantidade: 20, precoCentavos: 16830 },
  { quantidade: 50, precoCentavos: 39600 },
  { quantidade: 100, precoCentavos: 74250 },
];

export function precoPack(quantidade: number): number {
  const preco = PACKS_CREDITOS[quantidade];
  if (preco === undefined) {
    throw new Error(`Pack de creditos com quantidade ${quantidade} nao encontrado.`);
  }
  return preco;
}

export function limiteArmacoes(planoId: string): number | null {
  const plano = PLANOS[planoId];
  if (!plano) {
    throw new Error(`Plano '${planoId}' desconhecido.`);
  }
  return plano.limiteArmacoes;
}
