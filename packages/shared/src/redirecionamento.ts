// Destino depois do login: so caminhos do proprio painel, para o parametro "proximo" nao virar redirecionamento aberto.

export function caminhoSeguroDoPainel(valor: string | null | undefined, padrao = '/painel'): string {
  if (!valor) return padrao;
  if (!/^\/painel(\/|\?|$)/.test(valor)) return padrao;
  if (valor.includes('..') || valor.includes('\\') || /[\u0000-\u001f]/.test(valor)) return padrao;
  return valor;
}
