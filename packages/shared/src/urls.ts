export function urlCatalogo(slug: string, dominioBase?: string): string {
  const envDominio =
    typeof globalThis !== 'undefined' &&
    typeof (globalThis as { process?: { env?: Record<string, string | undefined> } }).process !==
      'undefined'
      ? (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
          ?.NEXT_PUBLIC_DOMINIO_BASE
      : undefined;

  const dominio = dominioBase || envDominio;

  if (dominio && dominio.trim().length > 0) {
    const cleanDominio = dominio.trim().replace(/^https?:\/\//, '').replace(/^\.+/, '');
    return `https://${slug}.${cleanDominio}`;
  }

  const nodeEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
    ?.NODE_ENV;
  if (nodeEnv === 'production') {
    return `https://${slug}.provotica.com.br`;
  }

  return `http://${slug}.localhost:3000`;
}

export function urlSite(caminho: string = ''): string {
  const env =
    typeof globalThis !== 'undefined' &&
    typeof (globalThis as { process?: { env?: Record<string, string | undefined> } }).process !==
      'undefined'
      ? (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
      : undefined;

  const envSiteUrl = env?.NEXT_PUBLIC_SITE_URL?.trim();
  let base: string;

  if (envSiteUrl && envSiteUrl.length > 0) {
    base = envSiteUrl.replace(/\/+$/, '');
  } else if (env?.NODE_ENV === 'production') {
    base = 'https://provotica.com.br';
  } else {
    base = 'http://localhost:3000';
  }

  if (!caminho) {
    return base;
  }

  const caminhoLimpo = caminho.startsWith('/') ? caminho : `/${caminho}`;
  return `${base}${caminhoLimpo}`;
}

export function urlPainel(caminho: string = ''): string {
  const env =
    typeof globalThis !== 'undefined' &&
    typeof (globalThis as { process?: { env?: Record<string, string | undefined> } }).process !==
      'undefined'
      ? (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
      : undefined;

  const envAppUrl = env?.NEXT_PUBLIC_APP_URL?.trim();
  let base: string;

  if (envAppUrl && envAppUrl.length > 0) {
    base = envAppUrl.replace(/\/+$/, '');
  } else if (env?.NODE_ENV === 'production') {
    base = 'https://app.provotica.com.br';
  } else {
    base = 'http://app.localhost:3000';
  }

  if (!caminho) {
    return base;
  }

  const caminhoLimpo = caminho.startsWith('/') ? caminho : `/${caminho}`;
  return `${base}${caminhoLimpo}`;
}
