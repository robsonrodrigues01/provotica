/** Foto tratada pelo motor (fundo transparente): a chave fica em `lojas/<id>/tratadas/`. Só ela flutua. */
export function ehFotoTratada(chaveOuUrl: string | null | undefined): boolean {
  return /(^|\/)tratadas\//.test(chaveOuUrl ?? '');
}
