import {
  hostParaRota as hostParaRotaShared,
  PALAVRAS_RESERVADAS,
  type SuperficieSubdominio,
} from '@provotica/shared';

const PALAVRAS_RESERVADAS_SET = new Set(PALAVRAS_RESERVADAS);

export type DestinoHost =
  | { tipo: 'marketing' }
  | { tipo: 'painel' }
  | { tipo: 'redirecionar_app' }
  | { tipo: 'loja'; slug: string }
  | { tipo: SuperficieSubdominio; prefixo: string }
  | { tipo: 'desconhecido' };

export type SearchParamsLike =
  | URLSearchParams
  | { get: (name: string) => string | null }
  | Record<string, string | string[] | undefined>
  | string
  | null
  | undefined;

function obterFallbackDesconhecido(): DestinoHost {
  if (process.env.NODE_ENV !== 'production' && process.env.DEV_FORCAR_LOJA?.trim()) {
    return {
      tipo: 'loja',
      slug: process.env.DEV_FORCAR_LOJA.trim(),
    };
  }
  return { tipo: 'desconhecido' };
}

function extrairParametroLoja(
  searchParams?: SearchParamsLike,
  queryNoHost?: string
): string | null {
  if (searchParams) {
    if (typeof (searchParams as any).get === 'function') {
      const v = (searchParams as { get: (n: string) => string | null }).get('loja');
      if (v) return v.trim().toLowerCase();
    } else if (typeof searchParams === 'string') {
      const q = searchParams.startsWith('?') ? searchParams.slice(1) : searchParams;
      const parsed = new URLSearchParams(q).get('loja');
      if (parsed) return parsed.trim().toLowerCase();
    } else if (typeof searchParams === 'object') {
      const v = (searchParams as Record<string, any>).loja;
      if (typeof v === 'string') return v.trim().toLowerCase();
    }
  }
  if (queryNoHost) {
    const parsed = new URLSearchParams(queryNoHost).get('loja');
    if (parsed) return parsed.trim().toLowerCase();
  }
  return null;
}

export function resolverDestinoHost(
  host: string | null | undefined,
  searchParams?: SearchParamsLike
): DestinoHost {
  if (!host) {
    return obterFallbackDesconhecido();
  }

  const queryNoHost = host.includes('?') ? host.split('?').slice(1).join('?') : '';
  const semQuery = host.split('?')[0];
  const hostLimpo = semQuery.split(':')[0].toLowerCase().trim();
  if (!hostLimpo) {
    return obterFallbackDesconhecido();
  }

  // painel redireciona para app.localhost / app.provotica.com.br
  if (
    hostLimpo === 'painel.provotica.com.br' ||
    hostLimpo === 'painel.localhost'
  ) {
    return { tipo: 'redirecionar_app' };
  }

  // app.provotica.com.br e app.localhost vao para o grupo painel
  if (
    hostLimpo === 'app.provotica.com.br' ||
    hostLimpo === 'app.localhost'
  ) {
    return { tipo: 'painel' };
  }

  // Hosts de previa da Vercel (*.vercel.app)
  const ehVercelApp = hostLimpo === 'vercel.app' || hostLimpo.endsWith('.vercel.app');
  if (ehVercelApp) {
    // 1. Painel em app.* ou host exato configurado em PREVIEW_HOST_PAINEL
    if (hostLimpo.startsWith('app.')) {
      return { tipo: 'painel' };
    }
    const previewHostPainel = process.env.PREVIEW_HOST_PAINEL?.toLowerCase().trim();
    if (previewHostPainel && hostLimpo === previewHostPainel) {
      return { tipo: 'painel' };
    }

    // 2. Previa de loja por ?loja=<slug> SOMENTE quando PREVIEW_LOJA_PARAM=1
    // e NODE_ENV=production com VERCEL_ENV=preview
    const permitirLojaPreview =
      process.env.PREVIEW_LOJA_PARAM === '1' &&
      process.env.NODE_ENV === 'production' &&
      process.env.VERCEL_ENV === 'preview';

    if (permitirLojaPreview) {
      const slugLoja = extrairParametroLoja(searchParams, queryNoHost);
      if (slugLoja && !PALAVRAS_RESERVADAS_SET.has(slugLoja)) {
        return { tipo: 'loja', slug: slugLoja };
      }
    }

    // 3. Caso padrao para Vercel: marketing (nunca vira loja por engano)
    return { tipo: 'marketing' };
  }

  const resultadoShared = hostParaRotaShared(hostLimpo);

  if (resultadoShared.tipo === 'loja' && resultadoShared.slug) {
    return {
      tipo: 'loja',
      slug: resultadoShared.slug,
    };
  }

  if (resultadoShared.tipo === 'desconhecido') {
    return obterFallbackDesconhecido();
  }

  if (resultadoShared.tipo !== 'app') {
    return resultadoShared;
  }

  // apex / localhost vai para marketing
  if (
    hostLimpo === 'provotica.com.br' ||
    hostLimpo === 'localhost' ||
    hostLimpo === '127.0.0.1' ||
    hostLimpo === 'www.provotica.com.br' ||
    hostLimpo === 'www.localhost'
  ) {
    return { tipo: 'marketing' };
  }

  // outros subdominios do sistema terminados em .provotica.com.br ou .localhost (ex.: admin, api)
  if (hostLimpo.endsWith('.provotica.com.br') || hostLimpo.endsWith('.localhost')) {
    return { tipo: 'painel' };
  }

  return { tipo: 'marketing' };
}
