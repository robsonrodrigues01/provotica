import { hostParaRota as hostParaRotaShared } from '@provotica/shared';

export type DestinoHost =
  | { tipo: 'marketing' }
  | { tipo: 'painel' }
  | { tipo: 'loja'; slug: string }
  | { tipo: 'desconhecido' };

export function resolverDestinoHost(host: string | null | undefined): DestinoHost {
  if (!host) {
    return { tipo: 'desconhecido' };
  }

  const hostLimpo = host.split(':')[0].toLowerCase().trim();
  if (!hostLimpo) {
    return { tipo: 'desconhecido' };
  }

  const resultadoShared = hostParaRotaShared(host);

  if (resultadoShared.tipo === 'loja' && resultadoShared.slug) {
    return {
      tipo: 'loja',
      slug: resultadoShared.slug,
    };
  }

  if (resultadoShared.tipo === 'desconhecido') {
    return { tipo: 'desconhecido' };
  }

  // resultadoShared.tipo === 'app'
  // apex / localhost vai para marketing
  if (
    hostLimpo === 'provotica.com.br' ||
    hostLimpo === 'localhost' ||
    hostLimpo === '127.0.0.1'
  ) {
    return { tipo: 'marketing' };
  }

  // www, app, painel vao para o painel
  if (
    hostLimpo === 'www.provotica.com.br' ||
    hostLimpo === 'app.provotica.com.br' ||
    hostLimpo === 'painel.provotica.com.br' ||
    hostLimpo === 'www.localhost' ||
    hostLimpo === 'app.localhost' ||
    hostLimpo === 'painel.localhost'
  ) {
    return { tipo: 'painel' };
  }

  // outros subdominios do sistema terminados em .localhost ou .provotica.com.br
  if (hostLimpo.endsWith('.provotica.com.br') || hostLimpo.endsWith('.localhost')) {
    return { tipo: 'painel' };
  }

  return { tipo: 'marketing' };
}
