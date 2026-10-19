/**
 * Utilitarios de validacao de contexto seguro para acesso a midia (camera).
 */

export interface ContextoAmbiente {
  isSecureContext?: boolean;
  hostname?: string;
}

/**
 * Verifica se o hostname atual e local (localhost, 127.0.0.1, ::1 ou subdominios .localhost).
 */
export function ehHostLocal(hostname?: string): boolean {
  if (!hostname) return false;
  const h = hostname.toLowerCase();
  return (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '[::1]' ||
    h === '::1' ||
    h.endsWith('.localhost')
  );
}

/**
 * Avalia se o contexto de execucao permite acesso a camera.
 * Ambientes seguros: HTTPS ou qualquer endereco local.
 */
export function ehContextoSeguro(contexto?: ContextoAmbiente): boolean {
  const isSecure = contexto?.isSecureContext !== undefined
    ? contexto.isSecureContext
    : (typeof window !== 'undefined' ? window.isSecureContext ?? true : true);

  const hostname = contexto?.hostname !== undefined
    ? contexto.hostname
    : (typeof window !== 'undefined' ? window.location?.hostname ?? 'localhost' : 'localhost');

  if (ehHostLocal(hostname)) {
    return true;
  }

  return Boolean(isSecure);
}
