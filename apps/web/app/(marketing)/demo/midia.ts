import { isIP } from 'node:net';

export function urlDaMidiaDemo(valor: string | null | undefined, publicada: boolean): string | undefined {
  if (!valor) return;

  try {
    const url = new URL(valor);
    if (url.username || url.password || !['http:', 'https:'].includes(url.protocol)) return;
    const host = url.hostname.replace(/^\[|\]$|\.$/g, '');
    if (publicada && (url.protocol !== 'https:' || !host.includes('.') || isIP(host) ||
      /\.(?:localhost|local|internal)$/i.test(host))) return;
    return url.href;
  } catch {
    return undefined;
  }
}
