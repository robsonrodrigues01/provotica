export const padrao = {
  fundo: '#002BFD',
  cor: '#ffffff',
  texto: 'Provar óculos',
  idioma: 'pt-BR',
  selo: true,
};
export type Estilo = typeof padrao;
export function validarEstilo(d: Partial<Estilo> | null): Estilo | null {
  const hex = /^#[a-f0-9]{6}$/i;
  if (
    !d ||
    typeof d.fundo !== 'string' ||
    !hex.test(d.fundo) ||
    typeof d.cor !== 'string' ||
    !hex.test(d.cor) ||
    typeof d.texto !== 'string' ||
    !d.texto.trim() ||
    d.texto.length > 60 ||
    !d.idioma ||
    !['pt-BR', 'en', 'es'].includes(d.idioma) ||
    typeof d.selo !== 'boolean'
  )
    return null;
  return {
    fundo: d.fundo,
    cor: d.cor,
    texto: d.texto.trim(),
    idioma: d.idioma,
    selo: d.selo,
  };
}
