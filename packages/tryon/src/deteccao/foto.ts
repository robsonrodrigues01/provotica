/**
 * Modulo de processamento e validacao de fotografias para prova virtual.
 * Valida formatos (JPEG, PNG, WEBP), tamanho (limite 15 MB), EXIF e redimensiona mantendo proporcao (maximo 1600 px).
 */

import { ErroProvador } from '../tipos';

export const TAMANHO_MAXIMO_FOTO_BYTES = 15 * 1024 * 1024; // 15 MB
export const DIMENSAO_MAXIMA_FOTO_PX = 1600;

export const TIPOS_IMAGEM_PERMITIDOS = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

/**
 * Calcula dimensoes reduzidas mantendo estritamente a proporcao original
 * para que o lado maior nao ultrapasse limiteMaximo (padrao 1600 px).
 */
export function calcularDimensoesRedimensionamento(
  largura: number,
  altura: number,
  limiteMaximo: number = DIMENSAO_MAXIMA_FOTO_PX
): { largura: number; altura: number; redimensionar: boolean } {
  if (largura <= 0 || altura <= 0 || !Number.isFinite(largura) || !Number.isFinite(altura)) {
    throw new ErroProvador('foto_invalida');
  }

  const maiorLado = Math.max(largura, altura);
  if (maiorLado <= limiteMaximo) {
    return {
      largura: Math.round(largura),
      altura: Math.round(altura),
      redimensionar: false,
    };
  }

  const escala = limiteMaximo / maiorLado;
  return {
    largura: Math.max(1, Math.round(largura * escala)),
    altura: Math.max(1, Math.round(altura * escala)),
    redimensionar: true,
  };
}

/**
 * Valida se o arquivo possui formato compativel e tamanho dentro do limite de 15 MB.
 */
export function validarArquivoImagem(file: Blob | File): void {
  if (!file) {
    throw new ErroProvador('foto_invalida');
  }

  if (file.size <= 0 || file.size > TAMANHO_MAXIMO_FOTO_BYTES) {
    throw new ErroProvador('foto_invalida');
  }

  const tipo = file.type ? file.type.toLowerCase() : '';
  if (tipo && TIPOS_IMAGEM_PERMITIDOS.has(tipo)) {
    return;
  }

  // Fallback caso o tipo mime venha em branco, checando a extensao do nome do arquivo
  if ('name' in file && typeof file.name === 'string') {
    const partes = file.name.split('.');
    const ext = partes.length > 1 ? partes.pop()?.toLowerCase() : '';
    if (ext && ['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
      return;
    }
  }

  throw new ErroProvador('foto_invalida');
}

/**
 * Carrega a foto como ImageBitmap, ajustando orientacao EXIF e redimensionando
 * para no maximo 1600 px mantendo a proporcao original.
 */
export async function carregarImagem(file: Blob | File): Promise<ImageBitmap> {
  validarArquivoImagem(file);

  if (typeof createImageBitmap !== 'function') {
    throw new ErroProvador('foto_invalida', 'Suporte a decodificacao de imagens indisponivel.');
  }

  let bitmapOriginal: ImageBitmap;
  try {
    try {
      bitmapOriginal = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      bitmapOriginal = await createImageBitmap(file);
    }
  } catch {
    throw new ErroProvador('foto_invalida');
  }

  const { width, height } = bitmapOriginal;
  const { largura, altura, redimensionar } = calcularDimensoesRedimensionamento(
    width,
    height,
    DIMENSAO_MAXIMA_FOTO_PX
  );

  if (!redimensionar) {
    return bitmapOriginal;
  }

  try {
    // Tenta primeiro redimensionar diretamente via createImageBitmap
    try {
      const redimensionado = await createImageBitmap(file, {
        imageOrientation: 'from-image',
        resizeWidth: largura,
        resizeHeight: altura,
        resizeQuality: 'high',
      });
      bitmapOriginal.close();
      return redimensionado;
    } catch {
      // Fallback usando canvas se resizeWidth nao for suportado
      if (typeof OffscreenCanvas !== 'undefined') {
        const offscreen = new OffscreenCanvas(largura, altura);
        const ctx = offscreen.getContext('2d');
        if (ctx) {
          ctx.drawImage(bitmapOriginal, 0, 0, largura, altura);
          bitmapOriginal.close();
          return await createImageBitmap(offscreen);
        }
      }

      if (typeof document !== 'undefined') {
        const canvas = document.createElement('canvas');
        canvas.width = largura;
        canvas.height = altura;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(bitmapOriginal, 0, 0, largura, altura);
          bitmapOriginal.close();
          return await createImageBitmap(canvas);
        }
      }

      return bitmapOriginal;
    }
  } catch {
    return bitmapOriginal;
  }
}
