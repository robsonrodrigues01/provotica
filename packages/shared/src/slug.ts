import { PALAVRAS_OFENSIVAS } from './palavras-ofensivas';

export { PALAVRAS_OFENSIVAS } from './palavras-ofensivas';

export const PALAVRAS_RESERVADAS: readonly string[] = Object.freeze([
  'admin',
  'administrator',
  'api',
  'app',
  'auth',
  'billing',
  'blog',
  'cdn',
  'config',
  'console',
  'dashboard',
  'dev',
  'docs',
  'embed',
  'empresas',
  'graphql',
  'help',
  'interno',
  'login',
  'logout',
  'loja',
  'mail',
  'metrics',
  'painel',
  'portal',
  'provotica',
  'root',
  'saas',
  'secure',
  'settings',
  'signin',
  'signup',
  'status',
  'suporte',
  'system',
  'tryon',
  'webhook',
  'webhooks',
  'www',
]);

const PALAVRAS_RESERVADAS_SET = new Set(PALAVRAS_RESERVADAS);

export function ehPalavraReservada(slug: string): boolean {
  if (!slug) return false;
  return PALAVRAS_RESERVADAS_SET.has(slug.toLowerCase());
}

/**
 * Normaliza substituicoes comuns de leetspeak:
 * 0 -> o, 1 -> i, 3 -> e, 4 -> a, 5 -> s, 7 -> t
 */
export function normalizarLeet(texto: string): string {
  if (!texto) return '';
  return texto
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't');
}

function extrairSegmentosComReconstrucao(slug: string): string[] {
  const segs = slug.split('-').filter(Boolean);
  const resultado: string[] = [...segs];
  let grupoLetras = '';

  for (const seg of segs) {
    if (seg.length === 1) {
      grupoLetras += seg;
    } else {
      if (grupoLetras.length > 1) {
        resultado.push(grupoLetras);
      }
      grupoLetras = '';
    }
  }
  if (grupoLetras.length > 1) {
    resultado.push(grupoLetras);
  }

  return resultado;
}

/**
 * Verifica se um slug contem palavras ofensivas.
 * Regras:
 * - Normaliza variacoes leet (0->o, 1->i, 3->e, 4->a, 5->s, 7->t).
 * - Palavras ofensivas curtas (menos de 5 letras): checadas por segmentos do hifen (incluindo letras isoladas agrupadas, ex: p-u-t-a).
 * - Palavras ofensivas longas (5 letras ou mais): checadas com 'contem' no texto com hifens removidos.
 */
export function ehPalavraOfensiva(slug: string): boolean {
  if (!slug) return false;

  const slugMinusculo = slug.toLowerCase();
  const slugLeet = normalizarLeet(slugMinusculo);

  // 1. Verificacao por segmentos de hifen para palavras curtas (< 5 letras)
  const segmentosNormais = extrairSegmentosComReconstrucao(slugMinusculo);
  const segmentosLeet = extrairSegmentosComReconstrucao(slugLeet);

  for (const palavra of PALAVRAS_OFENSIVAS) {
    if (palavra.length < 5) {
      if (
        segmentosNormais.includes(palavra) ||
        segmentosLeet.includes(palavra)
      ) {
        return true;
      }
    }
  }

  // 2. Verificacao de "contem" para palavras longas (>= 5 letras) com hifens removidos
  const textoSemHifenNormal = slugMinusculo.replace(/-/g, '');
  const textoSemHifenLeet = slugLeet.replace(/-/g, '');

  for (const palavra of PALAVRAS_OFENSIVAS) {
    if (palavra.length >= 5) {
      if (
        textoSemHifenNormal.includes(palavra) ||
        textoSemHifenLeet.includes(palavra)
      ) {
        return true;
      }
    }
  }

  return false;
}

export function normalizarSlug(texto: string): string {
  if (!texto) return '';

  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export interface ResultadoValidacaoSlug {
  valido: boolean;
  ok?: boolean;
  erro?: string;
  motivo?: 'invalido' | 'reservado' | 'ofensivo';
}

export function validarSlug(slug: string): ResultadoValidacaoSlug {
  if (!slug || typeof slug !== 'string') {
    return {
      valido: false,
      ok: false,
      motivo: 'invalido',
      erro: 'Slug nao pode ser vazio',
    };
  }

  const slugNormalizado = slug.trim().toLowerCase();

  if (slugNormalizado.length < 3) {
    return {
      valido: false,
      ok: false,
      motivo: 'invalido',
      erro: 'Slug deve ter no minimo 3 caracteres',
    };
  }

  if (slugNormalizado.length > 50) {
    return {
      valido: false,
      ok: false,
      motivo: 'invalido',
      erro: 'Slug deve ter no maximo 50 caracteres',
    };
  }

  const formatoValido = /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slugNormalizado);
  if (!formatoValido) {
    return {
      valido: false,
      ok: false,
      motivo: 'invalido',
      erro: 'Slug deve conter apenas letras minusculas, numeros e hifens intermediarios',
    };
  }

  if (ehPalavraReservada(slugNormalizado)) {
    return {
      valido: false,
      ok: false,
      motivo: 'reservado',
      erro: 'Slug reservado pelo sistema',
    };
  }

  if (ehPalavraOfensiva(slugNormalizado)) {
    return {
      valido: false,
      ok: false,
      motivo: 'ofensivo',
      erro: 'Slug contem termos ofensivos ou inapropriados',
    };
  }

  return { valido: true, ok: true };
}

export type SuperficieSubdominio =
  | 'empresas'
  | 'docs'
  | 'console'
  | 'embed'
  | 'interno'
  | 'api';

export const ROTAS_SUBDOMINIOS: Readonly<Record<SuperficieSubdominio, string>> = Object.freeze({
  empresas: '/empresas',
  docs: '/docs',
  console: '/console',
  embed: '/embed',
  interno: '/interno',
  api: '/api/v1',
});

export type ResultadoHostParaRota =
  | { tipo: 'loja'; slug: string }
  | { tipo: 'app' }
  | { tipo: SuperficieSubdominio; prefixo: string }
  | { tipo: 'desconhecido' };

function ehSuperficieSubdominio(subdominio: string): subdominio is SuperficieSubdominio {
  return Object.prototype.hasOwnProperty.call(ROTAS_SUBDOMINIOS, subdominio);
}

function resolverSubdominio(subdominio: string): ResultadoHostParaRota {
  if (!subdominio || subdominio.includes('.')) {
    return { tipo: 'desconhecido' };
  }
  if (ehSuperficieSubdominio(subdominio)) {
    return { tipo: subdominio, prefixo: ROTAS_SUBDOMINIOS[subdominio] };
  }
  if (PALAVRAS_RESERVADAS_SET.has(subdominio)) {
    return { tipo: 'app' };
  }
  return { tipo: 'loja', slug: subdominio };
}

export function hostParaRota(host: string | null | undefined): ResultadoHostParaRota {
  if (!host) {
    return { tipo: 'desconhecido' };
  }

  const hostLimpo = host.split(':')[0].toLowerCase().trim();

  if (
    hostLimpo === 'provotica.com.br' ||
    hostLimpo === 'www.provotica.com.br' ||
    hostLimpo === 'app.provotica.com.br' ||
    hostLimpo === 'localhost' ||
    hostLimpo === '127.0.0.1' ||
    hostLimpo === 'app.localhost'
  ) {
    return { tipo: 'app' };
  }

  if (hostLimpo.endsWith('.provotica.com.br')) {
    const subdominio = hostLimpo.slice(0, -'.provotica.com.br'.length);
    return resolverSubdominio(subdominio);
  }

  if (hostLimpo.endsWith('.localhost')) {
    const subdominio = hostLimpo.slice(0, -'.localhost'.length);
    return resolverSubdominio(subdominio);
  }

  return { tipo: 'desconhecido' };
}
