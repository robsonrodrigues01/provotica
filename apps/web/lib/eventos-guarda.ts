// Guardas de seguranca e validacao para coleta de eventos anonimos
// Implementacao com funcoes puras e limitador em memoria (sem dependencias externas).

export type TipoEvento =
  | 'visita'
  | 'produto_visto'
  | 'prova_camera'
  | 'prova_foto'
  | 'quero_este'
  | 'favorito'
  | 'compartilhamento'
  | 'busca_sem_resultado';

export const TIPOS_EVENTO: readonly TipoEvento[] = Object.freeze([
  'visita',
  'produto_visto',
  'prova_camera',
  'prova_foto',
  'quero_este',
  'favorito',
  'compartilhamento',
  'busca_sem_resultado',
]);

const REGEX_ROBO =
  /bot|crawler|spider|headless|lighthouse|preview|facebookexternalhit|slurp|curl|wget|python|node-fetch|axios/i;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Identifica se a requisicao provém de robo, crawler ou prefetch.
 * Nesses casos, a resposta e 204 silenciosa e o evento nao e contabilizado.
 */
export function ehRobo(
  userAgent: string | null | undefined,
  headers?: Headers | Record<string, string | string[] | undefined> | null,
  metodo?: string | null
): boolean {
  if (metodo && metodo.toUpperCase() === 'HEAD') {
    return true;
  }

  if (!userAgent || !userAgent.trim()) {
    return true;
  }

  if (REGEX_ROBO.test(userAgent)) {
    return true;
  }

  if (headers) {
    const obterCabecalho = (nome: string): string | null => {
      if (typeof (headers as any).get === 'function') {
        return (headers as Headers).get(nome);
      }
      const chaves = Object.keys(headers);
      const chaveEncontrada = chaves.find(
        (c) => c.toLowerCase() === nome.toLowerCase()
      );
      if (!chaveEncontrada) return null;
      const valor = (headers as Record<string, any>)[chaveEncontrada];
      return Array.isArray(valor) ? valor.join(', ') : (valor ?? null);
    };

    const secPurpose = (obterCabecalho('sec-purpose') || '').toLowerCase();
    const purpose = (obterCabecalho('purpose') || '').toLowerCase();

    if (secPurpose.includes('prefetch') || purpose.includes('prefetch')) {
      return true;
    }
  }

  return false;
}

export interface CorpoEventoValidado {
  tipo: TipoEvento;
  produtoId?: string | null;
  termo?: string | null;
}

export interface ResultadoValidacaoCorpo {
  valido: boolean;
  erro?: string;
  dados?: CorpoEventoValidado;
}

/**
 * Valida o corpo JSON da requisicao de forma estrita.
 * Apenas 'tipo', 'produtoId' e 'termo' sao aceitos. Qualquer campo extra invalida o corpo.
 */
export function validarCorpo(json: unknown): ResultadoValidacaoCorpo {
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    return { valido: false, erro: 'Corpo da requisicao deve ser um objeto JSON' };
  }

  const objeto = json as Record<string, unknown>;
  const chaves = Object.keys(objeto);

  // Rejeita qualquer campo extra (ex: loja_id, lojaId, ip, timestamp, etc.)
  for (const chave of chaves) {
    if (chave !== 'tipo' && chave !== 'produtoId' && chave !== 'termo') {
      return { valido: false, erro: `Campo extra nao permitido: ${chave}` };
    }
  }

  // Validacao de tipo
  if (typeof objeto.tipo !== 'string') {
    return { valido: false, erro: 'Campo tipo e obrigatorio e deve ser string' };
  }

  const tipo = objeto.tipo as TipoEvento;
  if (!TIPOS_EVENTO.includes(tipo)) {
    return { valido: false, erro: `Tipo de evento invalido: ${objeto.tipo}` };
  }

  // Validacao de produtoId (opcional)
  let produtoId: string | null = null;
  if ('produtoId' in objeto && objeto.produtoId !== undefined && objeto.produtoId !== null) {
    if (typeof objeto.produtoId !== 'string' || !UUID_REGEX.test(objeto.produtoId)) {
      return { valido: false, erro: 'Campo produtoId deve ser um UUID valido' };
    }
    produtoId = objeto.produtoId;
  }

  // Validacao de termo (so aceito em busca_sem_resultado)
  let termo: string | null = null;
  if (tipo !== 'busca_sem_resultado') {
    if ('termo' in objeto && objeto.termo !== undefined && objeto.termo !== null && objeto.termo !== '') {
      return { valido: false, erro: 'Campo termo so e permitido para o tipo busca_sem_resultado' };
    }
  } else {
    if (typeof objeto.termo !== 'string') {
      return { valido: false, erro: 'Campo termo e obrigatorio para o tipo busca_sem_resultado' };
    }

    const termoLimpo = objeto.termo.trim().toLowerCase();
    if (termoLimpo.length < 3 || termoLimpo.length > 60) {
      return { valido: false, erro: 'Termo deve conter entre 3 e 60 caracteres' };
    }

    if (termoLimpo.includes('@')) {
      return { valido: false, erro: 'Termo nao pode conter caracteres especiais como @' };
    }

    const digitos = termoLimpo.match(/\d/g);
    if ((digitos && digitos.length >= 6) || /\d{6}/.test(termoLimpo)) {
      return { valido: false, erro: 'Termo nao pode conter sequencias de 6 ou mais digitos' };
    }

    termo = termoLimpo;
  }

  return {
    valido: true,
    dados: {
      tipo,
      produtoId,
      termo,
    },
  };
}

export interface OpcoesLimitador {
  janelaMs: number;
  max: number;
}

export interface Limitador {
  consumir(chave: string, agora?: number): boolean;
  permitir(chave: string, agora?: number): boolean;
  limpar(): void;
  obterTamanho(): number;
}

/**
 * Cria um limitador de taxa por janela deslizante em memoria com purga automatica.
 */
export function criarLimitador(opcoes: OpcoesLimitador): Limitador {
  const { janelaMs, max } = opcoes;
  const mapa = new Map<string, number[]>();

  function purgar(chave: string, agora: number): number[] {
    const limite = agora - janelaMs;
    const lista = mapa.get(chave);
    if (!lista) return [];
    const filtrados = lista.filter((t) => t > limite);
    if (filtrados.length === 0) {
      mapa.delete(chave);
      return [];
    }
    mapa.set(chave, filtrados);
    return filtrados;
  }

  function consumir(chave: string, agora = Date.now()): boolean {
    const atuais = purgar(chave, agora);
    if (atuais.length >= max) {
      return false;
    }
    atuais.push(agora);
    mapa.set(chave, atuais);

    // Faxina periodica se o mapa acumular muitas chaves
    if (mapa.size > 2000) {
      const limite = agora - janelaMs;
      for (const [k, v] of mapa.entries()) {
        const f = v.filter((t) => t > limite);
        if (f.length === 0) {
          mapa.delete(k);
        } else {
          mapa.set(k, f);
        }
      }
    }

    return true;
  }

  return {
    consumir,
    permitir: consumir,
    limpar() {
      mapa.clear();
    },
    obterTamanho() {
      return mapa.size;
    },
  };
}
