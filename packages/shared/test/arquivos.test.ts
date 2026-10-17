import { describe, it, expect } from 'vitest';
import {
  detectarTipoArquivo,
  FINALIDADES_UPLOAD,
  LIMITE_FOTO_BYTES,
  LIMITE_GLB_BYTES,
  LIMITE_LOGO_BYTES,
  MAX_FOTOS_EXTRAS,
} from '../src/arquivos.js';

describe('Arquivos e Uploads (@provotica/shared)', () => {
  it('detectarTipoArquivo deve reconhecer cabecalhos reais de JPEG, PNG, WEBP e GLB', () => {
    // Cabecalho real JPEG (FF D8 FF ...)
    const jpegBytes = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    ]);
    expect(detectarTipoArquivo(jpegBytes)).toBe('jpeg');

    // Cabecalho real PNG (89 50 4E 47 0D 0A 1A 0A ...)
    const pngBytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    expect(detectarTipoArquivo(pngBytes)).toBe('png');

    // Cabecalho real WEBP (RIFF .... WEBP)
    const webpBytes = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, // RIFF
      0x24, 0x00, 0x00, 0x00, // tamanho
      0x57, 0x45, 0x42, 0x50, // WEBP
      0x56, 0x50, 0x38, 0x20, // VP8_
    ]);
    expect(detectarTipoArquivo(webpBytes)).toBe('webp');

    // Cabecalho real GLB (glTF 0x67 0x6C 0x54 0x46 ...)
    const glbBytes = new Uint8Array([
      0x67, 0x6c, 0x54, 0x46, // glTF
      0x02, 0x00, 0x00, 0x00, // versao 2
      0x50, 0x00, 0x00, 0x00, // tamanho
    ]);
    expect(detectarTipoArquivo(glbBytes)).toBe('glb');
  });

  it('detectarTipoArquivo deve retornar null para bytes de lixo e outros formatos', () => {
    // Texto simples em ASCII
    const textoBytes = new TextEncoder().encode('Este e um arquivo de texto comum');
    expect(detectarTipoArquivo(textoBytes)).toBeNull();

    // PDF (%PDF)
    const pdfBytes = new TextEncoder().encode('%PDF-1.7 header');
    expect(detectarTipoArquivo(pdfBytes)).toBeNull();

    // GIF (GIF89a)
    const gifBytes = new TextEncoder().encode('GIF89a image data');
    expect(detectarTipoArquivo(gifBytes)).toBeNull();

    // Binario aleatorio
    const lixoBinario = new Uint8Array([0x00, 0x11, 0x22, 0x33, 0x44, 0x55]);
    expect(detectarTipoArquivo(lixoBinario)).toBeNull();

    // Arrays vazios ou curtos demais
    expect(detectarTipoArquivo(new Uint8Array([]))).toBeNull();
    expect(detectarTipoArquivo(new Uint8Array([0xff, 0xd8]))).toBeNull();
    expect(detectarTipoArquivo(null as any)).toBeNull();
    expect(detectarTipoArquivo(undefined as any)).toBeNull();
  });

  it('deve exportar configuracoes corretas de FINALIDADES_UPLOAD e limites', () => {
    expect(LIMITE_FOTO_BYTES).toBe(5 * 1024 * 1024);
    expect(LIMITE_GLB_BYTES).toBe(25 * 1024 * 1024);
    expect(LIMITE_LOGO_BYTES).toBe(2 * 1024 * 1024);
    expect(MAX_FOTOS_EXTRAS).toBe(8);

    const finalidades = ['foto_frente', 'foto_lado', 'foto_extra', 'glb', 'logo'] as const;
    for (const f of finalidades) {
      expect(FINALIDADES_UPLOAD[f]).toBeDefined();
      expect(FINALIDADES_UPLOAD[f].mimes.length).toBeGreaterThan(0);
      expect(FINALIDADES_UPLOAD[f].extensoes.length).toBeGreaterThan(0);
      expect(FINALIDADES_UPLOAD[f].limiteBytes).toBeGreaterThan(0);
      expect(FINALIDADES_UPLOAD[f].tipoMagic.length).toBeGreaterThan(0);
    }

    expect(FINALIDADES_UPLOAD.foto_frente.limiteBytes).toBe(LIMITE_FOTO_BYTES);
    expect(FINALIDADES_UPLOAD.foto_lado.limiteBytes).toBe(LIMITE_FOTO_BYTES);
    expect(FINALIDADES_UPLOAD.foto_extra.limiteBytes).toBe(LIMITE_FOTO_BYTES);
    expect(FINALIDADES_UPLOAD.glb.limiteBytes).toBe(LIMITE_GLB_BYTES);
    expect(FINALIDADES_UPLOAD.logo.limiteBytes).toBe(LIMITE_LOGO_BYTES);

    expect(FINALIDADES_UPLOAD.glb.mimes).toContain('model/gltf-binary');
    expect(FINALIDADES_UPLOAD.glb.tipoMagic).toEqual(['glb']);

    expect(FINALIDADES_UPLOAD.logo.mimes).not.toContain('image/svg+xml');
    expect(FINALIDADES_UPLOAD.logo.tipoMagic).not.toContain('svg');
  });
});
