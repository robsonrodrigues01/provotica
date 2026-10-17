export const LIMITE_FOTO_BYTES = 5 * 1024 * 1024;
export const LIMITE_GLB_BYTES = 25 * 1024 * 1024;
export const LIMITE_LOGO_BYTES = 2 * 1024 * 1024;
export const MAX_FOTOS_EXTRAS = 8;

export type FinalidadeUpload = 'foto_frente' | 'foto_lado' | 'foto_extra' | 'glb' | 'logo';
export type TipoArquivoMagic = 'jpeg' | 'png' | 'webp' | 'glb';

export interface FinalidadeUploadConfig {
  mimes: readonly string[];
  extensoes: readonly string[];
  limiteBytes: number;
  tipoMagic: readonly TipoArquivoMagic[];
}

export const FINALIDADES_UPLOAD: Record<FinalidadeUpload, FinalidadeUploadConfig> = {
  foto_frente: {
    mimes: ['image/jpeg', 'image/png', 'image/webp'],
    extensoes: ['jpg', 'jpeg', 'png', 'webp'],
    limiteBytes: LIMITE_FOTO_BYTES,
    tipoMagic: ['jpeg', 'png', 'webp'],
  },
  foto_lado: {
    mimes: ['image/jpeg', 'image/png', 'image/webp'],
    extensoes: ['jpg', 'jpeg', 'png', 'webp'],
    limiteBytes: LIMITE_FOTO_BYTES,
    tipoMagic: ['jpeg', 'png', 'webp'],
  },
  foto_extra: {
    mimes: ['image/jpeg', 'image/png', 'image/webp'],
    extensoes: ['jpg', 'jpeg', 'png', 'webp'],
    limiteBytes: LIMITE_FOTO_BYTES,
    tipoMagic: ['jpeg', 'png', 'webp'],
  },
  glb: {
    mimes: ['model/gltf-binary'],
    extensoes: ['glb'],
    limiteBytes: LIMITE_GLB_BYTES,
    tipoMagic: ['glb'],
  },
  logo: {
    mimes: ['image/jpeg', 'image/png', 'image/webp'],
    extensoes: ['jpg', 'jpeg', 'png', 'webp'],
    limiteBytes: LIMITE_LOGO_BYTES,
    tipoMagic: ['jpeg', 'png', 'webp'],
  },
} as const;

export function detectarTipoArquivo(bytes: Uint8Array): TipoArquivoMagic | null {
  if (!bytes || !(bytes instanceof Uint8Array) || bytes.length < 3) {
    return null;
  }

  // JPEG: FFD8FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }

  // PNG: 89504E47
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'png';
  }

  // GLB: glTF (0x67 0x6C 0x54 0x46)
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x67 &&
    bytes[1] === 0x6c &&
    bytes[2] === 0x54 &&
    bytes[3] === 0x46
  ) {
    return 'glb';
  }

  // WEBP: RIFF....WEBP (0..3: RIFF, 8..11: WEBP)
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'webp';
  }

  return null;
}
