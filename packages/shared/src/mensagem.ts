export const MENSAGEM_PADRAO_QUERO_ESTE = 'Olá! Tenho interesse neste modelo.';

export function montarMensagemQueroEste(
  modelo: string,
  link: string,
  template?: string | null
): string {
  const baseTemplate =
    template && template.trim().length > 0
      ? template
      : MENSAGEM_PADRAO_QUERO_ESTE;

  let texto = baseTemplate
    .replaceAll('{modelo}', modelo)
    .replaceAll('{link}', link);

  const temModelo = modelo.length > 0 && texto.includes(modelo);
  const temLink = link.length > 0 && texto.includes(link);

  const anexos: string[] = [];
  if (!temModelo) {
    anexos.push(`Modelo: ${modelo}`);
  }
  if (!temLink) {
    anexos.push(`Link: ${link}`);
  }

  if (anexos.length > 0) {
    texto = `${texto}\n${anexos.join('\n')}`;
  }

  return texto;
}
