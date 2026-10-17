import { formatarReais, TIPOS_PRODUTO, PUBLICOS } from './produto';
import { urlCatalogo } from './urls';

export interface ProdutoParaFiltro {
  id: string;
  marca: string;
  nome: string;
  tipo?: string | null;
  publico?: string | null;
  precoCentavos?: number | null;
  descontoPercentual?: number | null;
  [key: string]: any;
}

export interface ConfigParaFiltro {
  mostrarPreco: boolean;
  mostrarDesconto: boolean;
  [key: string]: any;
}

export interface FiltrosCatalogo {
  q?: string;
  tipo?: string;
  publico?: string;
  marca?: string;
  precoMinCentavos?: number;
  precoMaxCentavos?: number;
}

export type RotuloPreco =
  | {
      tipo: 'consulte';
      texto: 'Consulte no WhatsApp';
      textoOriginal?: undefined;
      desconto?: undefined;
    }
  | {
      tipo: 'preco';
      texto: string;
      textoOriginal?: string;
      desconto?: number;
    };

export interface OpcaoFiltroItem {
  valor: string;
  rotulo: string;
  qtd: number;
}

export interface FaixaPreco {
  min: number;
  max: number;
}

export interface OpcoesDeFiltroResultado {
  tipos: OpcaoFiltroItem[];
  publicos: OpcaoFiltroItem[];
  marcas: OpcaoFiltroItem[];
  faixaPreco: FaixaPreco | null;
}

export function normalizarTexto(s: string | null | undefined): string {
  if (!s || typeof s !== 'string') {
    return '';
  }
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

export function precoFinalCentavos(
  p: { precoCentavos?: number | null; descontoPercentual?: number | null } | null | undefined,
  mostrarDesconto: boolean
): number | null {
  if (!p || p.precoCentavos === null || p.precoCentavos === undefined) {
    return null;
  }
  const preco = Number(p.precoCentavos);
  if (!Number.isFinite(preco) || preco < 0) {
    return null;
  }
  if (!mostrarDesconto) {
    return Math.round(preco);
  }
  const desc = Number(p.descontoPercentual);
  if (!Number.isFinite(desc) || desc <= 0) {
    return Math.round(preco);
  }
  const descLimitado = Math.min(100, Math.max(0, desc));
  return Math.round((preco * (100 - descLimitado)) / 100);
}

export function rotuloPreco(
  p: { precoCentavos?: number | null; descontoPercentual?: number | null } | null | undefined,
  config: { mostrarPreco: boolean; mostrarDesconto: boolean },
  comSimbolo = true
): RotuloPreco {
  if (!config || !config.mostrarPreco || !p || p.precoCentavos === null || p.precoCentavos === undefined) {
    return { tipo: 'consulte', texto: 'Consulte no WhatsApp' };
  }

  const precoCheio = Number(p.precoCentavos);
  if (!Number.isFinite(precoCheio) || precoCheio <= 0) {
    return { tipo: 'consulte', texto: 'Consulte no WhatsApp' };
  }

  const precoFinal = precoFinalCentavos(p, config.mostrarDesconto);
  if (precoFinal === null) {
    return { tipo: 'consulte', texto: 'Consulte no WhatsApp' };
  }

  const texto = formatarReais(precoFinal, comSimbolo);
  const desc = Number(p.descontoPercentual);
  const temDescontoValido =
    config.mostrarDesconto && Number.isFinite(desc) && desc > 0 && desc <= 100;

  if (temDescontoValido) {
    return {
      tipo: 'preco',
      texto,
      textoOriginal: formatarReais(Math.round(precoCheio), comSimbolo),
      desconto: Math.round(desc),
    };
  }

  return {
    tipo: 'preco',
    texto,
  };
}

export function filtrarCatalogo<T extends ProdutoParaFiltro>(
  produtos: T[],
  filtros: FiltrosCatalogo,
  config: ConfigParaFiltro
): T[] {
  if (!Array.isArray(produtos) || produtos.length === 0) {
    return [];
  }

  const qNorm = normalizarTexto(filtros.q);
  const termosBusca = qNorm.length > 0 ? qNorm.split(' ').filter(Boolean) : [];

  const tipoFiltro = filtros.tipo ? normalizarTexto(filtros.tipo) : '';
  const publicoFiltro = filtros.publico ? normalizarTexto(filtros.publico) : '';
  const marcaFiltro = filtros.marca ? normalizarTexto(filtros.marca) : '';

  const precoAtivo = Boolean(
    config &&
      config.mostrarPreco &&
      ((typeof filtros.precoMinCentavos === 'number' &&
        Number.isFinite(filtros.precoMinCentavos) &&
        filtros.precoMinCentavos >= 0) ||
        (typeof filtros.precoMaxCentavos === 'number' &&
          Number.isFinite(filtros.precoMaxCentavos) &&
          filtros.precoMaxCentavos >= 0))
  );

  const minCentavos =
    typeof filtros.precoMinCentavos === 'number' && Number.isFinite(filtros.precoMinCentavos)
      ? filtros.precoMinCentavos
      : null;
  const maxCentavos =
    typeof filtros.precoMaxCentavos === 'number' && Number.isFinite(filtros.precoMaxCentavos)
      ? filtros.precoMaxCentavos
      : null;

  return produtos.filter((prod) => {
    if (termosBusca.length > 0) {
      const alvo = normalizarTexto(`${prod.marca || ''} ${prod.nome || ''}`);
      const atendeBusca = termosBusca.every((termo) => alvo.includes(termo));
      if (!atendeBusca) {
        return false;
      }
    }

    if (tipoFiltro.length > 0) {
      const tipoProd = normalizarTexto(prod.tipo);
      if (tipoProd !== tipoFiltro) {
        return false;
      }
    }

    if (publicoFiltro.length > 0) {
      const pubProd = normalizarTexto(prod.publico);
      if (pubProd !== publicoFiltro) {
        return false;
      }
    }

    if (marcaFiltro.length > 0) {
      const marcaProd = normalizarTexto(prod.marca);
      if (marcaProd !== marcaFiltro) {
        return false;
      }
    }

    if (precoAtivo) {
      const finalCentavos = precoFinalCentavos(prod, config.mostrarDesconto);
      if (finalCentavos === null || finalCentavos === undefined || finalCentavos < 0) {
        return false;
      }
      if (minCentavos !== null && finalCentavos < minCentavos) {
        return false;
      }
      if (maxCentavos !== null && finalCentavos > maxCentavos) {
        return false;
      }
    }

    return true;
  });
}

const ROTULOS_PUBLICO: Record<string, string> = {
  masculino: 'Masculino',
  feminino: 'Feminino',
  unissex: 'Unissex',
};

export function opcoesDeFiltro(
  produtos: ProdutoParaFiltro[],
  config: ConfigParaFiltro
): OpcoesDeFiltroResultado {
  const contagemTipos = new Map<string, number>();
  const contagemPublicos = new Map<string, number>();
  const contagemMarcas = new Map<string, number>();
  const precosValidos: number[] = [];

  if (Array.isArray(produtos)) {
    for (const prod of produtos) {
      if (prod.tipo && typeof prod.tipo === 'string' && prod.tipo.trim().length > 0) {
        const t = prod.tipo.trim();
        contagemTipos.set(t, (contagemTipos.get(t) || 0) + 1);
      }

      if (prod.publico && typeof prod.publico === 'string' && prod.publico.trim().length > 0) {
        const p = prod.publico.trim();
        contagemPublicos.set(p, (contagemPublicos.get(p) || 0) + 1);
      }

      if (prod.marca && typeof prod.marca === 'string' && prod.marca.trim().length > 0) {
        const m = prod.marca.trim();
        contagemMarcas.set(m, (contagemMarcas.get(m) || 0) + 1);
      }

      if (config && config.mostrarPreco) {
        const precoCheio = Number(prod.precoCentavos);
        if (Number.isFinite(precoCheio) && precoCheio > 0) {
          const finalCentavos = precoFinalCentavos(prod, config.mostrarDesconto);
          if (typeof finalCentavos === 'number' && Number.isFinite(finalCentavos) && finalCentavos >= 0) {
            precosValidos.push(finalCentavos);
          }
        }
      }
    }
  }

  const tipos: OpcaoFiltroItem[] = Array.from(contagemTipos.entries()).map(([valor, qtd]) => {
    const encontrado = TIPOS_PRODUTO.find((item) => item.id === valor);
    return {
      valor,
      rotulo: encontrado ? encontrado.rotulo : valor,
      qtd,
    };
  });
  tipos.sort((a, b) => b.qtd - a.qtd || a.rotulo.localeCompare(b.rotulo, 'pt-BR'));

  const publicos: OpcaoFiltroItem[] = Array.from(contagemPublicos.entries()).map(([valor, qtd]) => {
    const rotulo =
      ROTULOS_PUBLICO[valor.toLowerCase()] ||
      (valor.charAt(0).toUpperCase() + valor.slice(1));
    return {
      valor,
      rotulo,
      qtd,
    };
  });
  publicos.sort((a, b) => b.qtd - a.qtd || a.rotulo.localeCompare(b.rotulo, 'pt-BR'));

  const marcas: OpcaoFiltroItem[] = Array.from(contagemMarcas.entries()).map(([valor, qtd]) => ({
    valor,
    rotulo: valor,
    qtd,
  }));
  marcas.sort((a, b) => b.qtd - a.qtd || a.rotulo.localeCompare(b.rotulo, 'pt-BR'));

  let faixaPreco: FaixaPreco | null = null;
  if (config && config.mostrarPreco && precosValidos.length > 0) {
    faixaPreco = {
      min: Math.min(...precosValidos),
      max: Math.max(...precosValidos),
    };
  }

  return {
    tipos,
    publicos,
    marcas,
    faixaPreco,
  };
}

export function montarLinkWhatsApp(
  whatsapp: string | null | undefined,
  mensagem: string
): string {
  const digitos = (whatsapp || '').replace(/\D/g, '');
  return `https://wa.me/${digitos}?text=${encodeURIComponent(mensagem || '')}`;
}

export function urlProduto(slug: string, id: string, dominioBase?: string): string {
  const base = urlCatalogo(slug, dominioBase);
  return `${base}/p/${id}`;
}

export function filtrosParaQuery(filtros: FiltrosCatalogo | null | undefined): string {
  if (!filtros || typeof filtros !== 'object') {
    return '';
  }
  const params = new URLSearchParams();

  if (typeof filtros.q === 'string' && filtros.q.trim().length > 0) {
    params.set('q', filtros.q.trim());
  }
  if (typeof filtros.tipo === 'string' && filtros.tipo.trim().length > 0) {
    params.set('tipo', filtros.tipo.trim());
  }
  if (typeof filtros.publico === 'string' && filtros.publico.trim().length > 0) {
    params.set('publico', filtros.publico.trim());
  }
  if (typeof filtros.marca === 'string' && filtros.marca.trim().length > 0) {
    params.set('marca', filtros.marca.trim());
  }
  if (
    typeof filtros.precoMinCentavos === 'number' &&
    Number.isFinite(filtros.precoMinCentavos) &&
    filtros.precoMinCentavos >= 0
  ) {
    params.set('min', String(Math.round(filtros.precoMinCentavos)));
  }
  if (
    typeof filtros.precoMaxCentavos === 'number' &&
    Number.isFinite(filtros.precoMaxCentavos) &&
    filtros.precoMaxCentavos >= 0
  ) {
    params.set('max', String(Math.round(filtros.precoMaxCentavos)));
  }

  return params.toString();
}

export function queryParaFiltros(
  entrada:
    | URLSearchParams
    | string
    | Record<string, string | string[] | undefined>
    | null
    | undefined
): FiltrosCatalogo {
  if (!entrada) {
    return {};
  }

  let params: URLSearchParams;
  if (typeof entrada === 'string') {
    const limpo = entrada.startsWith('?') ? entrada.slice(1) : entrada;
    params = new URLSearchParams(limpo);
  } else if (entrada instanceof URLSearchParams) {
    params = entrada;
  } else if (typeof entrada === 'object') {
    params = new URLSearchParams();
    for (const [k, v] of Object.entries(entrada)) {
      if (typeof v === 'string') {
        params.set(k, v);
      } else if (Array.isArray(v) && v.length > 0 && typeof v[0] === 'string') {
        params.set(k, v[0]);
      }
    }
  } else {
    return {};
  }

  const filtros: FiltrosCatalogo = {};

  const q = params.get('q');
  if (q && q.trim().length > 0) {
    filtros.q = q.trim();
  }

  const tipo = params.get('tipo');
  if (tipo && tipo.trim().length > 0) {
    filtros.tipo = tipo.trim();
  }

  const publico = params.get('publico');
  if (publico && publico.trim().length > 0) {
    filtros.publico = publico.trim();
  }

  const marca = params.get('marca');
  if (marca && marca.trim().length > 0) {
    filtros.marca = marca.trim();
  }

  const min = params.get('min');
  if (min && /^\d+$/.test(min.trim())) {
    const num = parseInt(min.trim(), 10);
    if (Number.isFinite(num) && num >= 0) {
      filtros.precoMinCentavos = num;
    }
  }

  const max = params.get('max');
  if (max && /^\d+$/.test(max.trim())) {
    const num = parseInt(max.trim(), 10);
    if (Number.isFinite(num) && num >= 0) {
      filtros.precoMaxCentavos = num;
    }
  }

  return filtros;
}
