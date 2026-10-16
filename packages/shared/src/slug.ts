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
  'dashboard',
  'dev',
  'docs',
  'graphql',
  'help',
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
  erro?: string;
}

export function validarSlug(slug: string): ResultadoValidacaoSlug {
  if (!slug || typeof slug !== 'string') {
    return { valido: false, erro: 'Slug nao pode ser vazio' };
  }

  const slugNormalizado = slug.trim().toLowerCase();

  if (slugNormalizado.length < 3) {
    return { valido: false, erro: 'Slug deve ter no minimo 3 caracteres' };
  }

  if (slugNormalizado.length > 50) {
    return { valido: false, erro: 'Slug deve ter no maximo 50 caracteres' };
  }

  const formatoValido = /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slugNormalizado);
  if (!formatoValido) {
    return {
      valido: false,
      erro: 'Slug deve conter apenas letras minusculas, numeros e hifens intermediarios',
    };
  }

  if (ehPalavraReservada(slugNormalizado)) {
    return {
      valido: false,
      erro: 'Slug reservado pelo sistema',
    };
  }

  return { valido: true };
}

export function hostParaRota(host: string | null | undefined): {
  tipo: 'loja' | 'app' | 'desconhecido';
  slug?: string;
} {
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
    if (!subdominio || subdominio.includes('.')) {
      return { tipo: 'desconhecido' };
    }
    if (PALAVRAS_RESERVADAS_SET.has(subdominio)) {
      return { tipo: 'app' };
    }
    return { tipo: 'loja', slug: subdominio };
  }

  if (hostLimpo.endsWith('.localhost')) {
    const subdominio = hostLimpo.slice(0, -'.localhost'.length);
    if (!subdominio || subdominio.includes('.')) {
      return { tipo: 'desconhecido' };
    }
    if (PALAVRAS_RESERVADAS_SET.has(subdominio)) {
      return { tipo: 'app' };
    }
    return { tipo: 'loja', slug: subdominio };
  }

  return { tipo: 'desconhecido' };
}
