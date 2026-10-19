/**
 * @provotica/tryon - render/tamanho-render.ts
 *
 * Calculo de resolucao de renderizacao a partir da fonte e do viewport.
 * Sem travessao e sem emoji.
 */

/**
 * Calcula as dimensoes ideais do canvas a partir da resolucao da fonte (camera ou foto),
 * do tamanho do elemento de exibicao na tela e da densidade de pixels (devicePixelRatio).
 * Mantem resolucao alta respeitando teto de desempenho e limite de dpr <= 2.
 */
export function dimensionarRender(
  sourceWidth: number,
  sourceHeight: number,
  displayWidth: number,
  displayHeight: number,
  pixelRatio: number = 1
): { width: number; height: number } {
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    return { width: 0, height: 0 };
  }

  const density = Math.max(1, Math.min(2, pixelRatio || 1));
  const dispW = displayWidth > 0 ? displayWidth : sourceWidth;
  const dispH = displayHeight > 0 ? displayHeight : sourceHeight;

  const cover = Math.max(dispW / sourceWidth, dispH / sourceHeight, 1);
  const maxDim = Math.max(sourceWidth, sourceHeight);
  const scale = Math.min(
    cover * density,
    1920 / maxDim,
    Math.sqrt(2000000 / (sourceWidth * sourceHeight))
  );

  return {
    width: Math.max(1, Math.floor(sourceWidth * scale)),
    height: Math.max(1, Math.floor(sourceHeight * scale)),
  };
}
