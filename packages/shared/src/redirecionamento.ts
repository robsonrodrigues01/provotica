// Destino depois do login: so caminhos do proprio painel, para o parametro "proximo" nao virar redirecionamento aberto.

export function caminhoSeguroDoPainel(valor: string | null | undefined, padrao = '/painel'): string {
  return caminhoSeguro(valor, /^\/painel(\/|\?|$)/, padrao);
}

// Volta depois do login para onde a pessoa clicou: painel, console da empresa ou area interna.
export function caminhoSeguroAposLogin(valor: string | null | undefined, padrao = '/painel'): string {
  return caminhoSeguro(valor, /^\/(painel|console|interno)(\/|\?|$)/, padrao);
}

function caminhoSeguro(valor: string | null | undefined, permitido: RegExp, padrao: string): string {
  if (!valor) return padrao;
  if (!permitido.test(valor)) return padrao;
  if (valor.includes('..') || valor.includes('\\') || /[\u0000-\u001f]/.test(valor)) return padrao;
  return valor;
}
