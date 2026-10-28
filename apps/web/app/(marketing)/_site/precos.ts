import { LISTA_PACKS_CREDITOS, precoAssinatura } from '@provotica/billing';

// Valores em centavos, sempre calculados pelas regras de @provotica/billing.
export const PRECO_VITRINE_MENSAL = precoAssinatura({ planoId: 'vitrine', lojas: 1 });

export function formatarReais(centavos: number): string {
  return `R$${(centavos / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function tabelaLojas(quantidades: number[] = [1, 2, 3]) {
  return quantidades.map((lojas) => ({
    lojas,
    mensal: precoAssinatura({ planoId: 'vitrine', lojas }),
    anual: precoAssinatura({ planoId: 'vitrine_anual', lojas }),
  }));
}

export function precosCartoes() {
  const umaMensal = precoAssinatura({ planoId: 'vitrine', lojas: 1 });
  const umaAnual = precoAssinatura({ planoId: 'vitrine_anual', lojas: 1 });
  const variasMensal = precoAssinatura({ planoId: 'vitrine', lojas: 2 }) / 2;
  const variasAnual = precoAssinatura({ planoId: 'vitrine_anual', lojas: 2 }) / 2;
  return {
    mensal: {
      uma: formatarReais(umaMensal),
      varias: formatarReais(variasMensal),
      unidade: 'por loja, por mês',
      notaUma: 'Troque para o anual e pague 10 meses em vez de 12.',
      notaVarias: 'Cobrança mensal com 10% de desconto.',
    },
    anual: {
      uma: formatarReais(umaAnual),
      varias: formatarReais(variasAnual),
      unidade: 'por loja, por ano',
      notaUma: `12 meses pelo preço de 10. Equivale a ${formatarReais(Math.round(umaAnual / 12))} por mês.`,
      notaVarias: `Equivale a ${formatarReais(Math.round(variasAnual / 12))} por mês, em cada loja.`,
    },
  };
}

export const PACKS = LISTA_PACKS_CREDITOS.map((pack) => ({
  ...pack,
  porCredito: Math.round(pack.precoCentavos / pack.quantidade),
}));
