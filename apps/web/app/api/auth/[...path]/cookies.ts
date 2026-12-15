/** Prefixa "neon-auth." com "__Secure-" sem duplicar o prefixo se o navegador já o enviar. */
export function prefixarCookiesNeonAuth(cookie: string): string {
  return cookie.replace(/(?<!__Secure-)neon-auth\./g, '__Secure-neon-auth.');
}
