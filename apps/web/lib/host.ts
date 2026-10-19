import { hostParaRota as hostParaRotaShared } from '@provotica/shared';

export type DestinoHost =
  | { tipo: 'marketing' }
  | { tipo: 'painel' }
  | { tipo: 'redirecionar_app' }
  | { tipo: 'loja'; slug: string }
  | { tipo: 'desconhecido' };

function obterFallbackDesconhecido(): DestinoHost {
  if (process.env.NODE_ENV !== 'production' && process.env.DEV_FORCAR_LOJA?.trim()) {
    return {
      tipo: 'loja',
      slug: process.env.DEV_FORCAR_LOJA.trim(),
    };
  }
  return { tipo: 'desconhecido' };
}

export function resolverDestinoHost(host: string | null | undefined): DestinoHost {
  if (!host) {
    return obterFallbackDesconhecido();
  }

  const hostLimpo = host.split(':')[0].toLowerCase().trim();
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

  const resultadoShared = hostParaRotaShared(host);

  if (resultadoShared.tipo === 'loja' && resultadoShared.slug) {
    return {
      tipo: 'loja',
      slug: resultadoShared.slug,
    };
  }

  if (resultadoShared.tipo === 'desconhecido') {
    return obterFallbackDesconhecido();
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

  // outros subdominios do sistema terminados em .provotica.com.br ou .localhost
  if (hostLimpo.endsWith('.provotica.com.br') || hostLimpo.endsWith('.localhost')) {
    return { tipo: 'painel' };
  }

  return { tipo: 'marketing' };
}
