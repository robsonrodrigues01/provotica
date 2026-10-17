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

  return `http://${slug}.localhost:3000`;
}
