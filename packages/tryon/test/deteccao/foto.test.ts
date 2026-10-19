import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  calcularDimensoesRedimensionamento,
  validarArquivoImagem,
  carregarImagem,
  TAMANHO_MAXIMO_FOTO_BYTES,
  DIMENSAO_MAXIMA_FOTO_PX,
} from '../../src/deteccao/foto';
import { ErroProvador } from '../../src/tipos';

describe('foto.ts - Validacao e redimensionamento proporcional de fotografias', () => {
  describe('validarArquivoImagem', () => {
    it('aceita formatos validos (JPEG, PNG, WEBP) com tamanho dentro do limite', () => {
      const jpg = new Blob([new Uint8Array(100)], { type: 'image/jpeg' });
      const png = new Blob([new Uint8Array(200)], { type: 'image/png' });
      const webp = new Blob([new Uint8Array(300)], { type: 'image/webp' });

      expect(() => validarArquivoImagem(jpg)).not.toThrow();
      expect(() => validarArquivoImagem(png)).not.toThrow();
      expect(() => validarArquivoImagem(webp)).not.toThrow();
    });

    it('aceita arquivos com tipo mime vazio se a extensao do nome for valida', () => {
      const fileJpg = new File([new Uint8Array(100)], 'rosto.jpg', { type: '' });
      const filePng = new File([new Uint8Array(100)], 'selfie.png', { type: '' });
      const fileWebp = new File([new Uint8Array(100)], 'perfil.webp', { type: '' });

      expect(() => validarArquivoImagem(fileJpg)).not.toThrow();
      expect(() => validarArquivoImagem(filePng)).not.toThrow();
      expect(() => validarArquivoImagem(fileWebp)).not.toThrow();
    });

    it('rejeita tipos mime nao suportados (ex: image/gif, application/pdf, text/plain)', () => {
      const gif = new Blob([new Uint8Array(100)], { type: 'image/gif' });
      const pdf = new Blob([new Uint8Array(100)], { type: 'application/pdf' });
      const txt = new Blob([new Uint8Array(100)], { type: 'text/plain' });

      expect(() => validarArquivoImagem(gif)).toThrowError(ErroProvador);
      expect(() => validarArquivoImagem(pdf)).toThrowError(ErroProvador);
      expect(() => validarArquivoImagem(txt)).toThrowError(ErroProvador);

      try {
        validarArquivoImagem(gif);
      } catch (err) {
        expect((err as ErroProvador).codigo).toBe('foto_invalida');
        expect((err as ErroProvador).mensagem).toMatch(/JPG, PNG ou WEBP/i);
      }
    });

    it('rejeita arquivos que ultrapassem 15 MB', () => {
      const tamanhoExcedido = TAMANHO_MAXIMO_FOTO_BYTES + 1;
      const arquivoGrande = {
        size: tamanhoExcedido,
        type: 'image/jpeg',
      } as unknown as Blob;

      expect(() => validarArquivoImagem(arquivoGrande)).toThrowError(ErroProvador);

      try {
        validarArquivoImagem(arquivoGrande);
      } catch (err) {
        expect((err as ErroProvador).codigo).toBe('foto_invalida');
      }
    });

    it('rejeita arquivos vazios ou inexistentes', () => {
      const arquivoVazio = new Blob([], { type: 'image/jpeg' });
      expect(() => validarArquivoImagem(arquivoVazio)).toThrowError(ErroProvador);
      expect(() => validarArquivoImagem(null as unknown as Blob)).toThrowError(ErroProvador);
    });
  });

  describe('calcularDimensoesRedimensionamento', () => {
    it('mantem dimensoes inalteradas quando lado maior <= 1600 px', () => {
      const dim1 = calcularDimensoesRedimensionamento(800, 600, DIMENSAO_MAXIMA_FOTO_PX);
      expect(dim1).toEqual({ largura: 800, altura: 600, redimensionar: false });

      const dim2 = calcularDimensoesRedimensionamento(1600, 1200, DIMENSAO_MAXIMA_FOTO_PX);
      expect(dim2).toEqual({ largura: 1600, altura: 1200, redimensionar: false });

      const dim3 = calcularDimensoesRedimensionamento(1024, 1536, DIMENSAO_MAXIMA_FOTO_PX);
      expect(dim3).toEqual({ largura: 1024, altura: 1536, redimensionar: false });
    });

    it('redimensiona proporcionalmente quando largura e o maior lado e excede 1600 px', () => {
      // 3200 x 2400 (proporcao 4:3) -> 1600 x 1200
      const dim = calcularDimensoesRedimensionamento(3200, 2400, 1600);
      expect(dim.redimensionar).toBe(true);
      expect(dim.largura).toBe(1600);
      expect(dim.altura).toBe(1200);
      expect(dim.largura / dim.altura).toBeCloseTo(3200 / 2400);
    });

    it('redimensiona proporcionalmente quando altura e o maior lado e excede 1600 px', () => {
      // 1200 x 2400 (proporcao 1:2) -> 800 x 1600
      const dim = calcularDimensoesRedimensionamento(1200, 2400, 1600);
      expect(dim.redimensionar).toBe(true);
      expect(dim.largura).toBe(800);
      expect(dim.altura).toBe(1600);
      expect(dim.largura / dim.altura).toBeCloseTo(1200 / 2400);
    });

    it('redimensiona imagem quadrada maior que 1600 px', () => {
      const dim = calcularDimensoesRedimensionamento(2000, 2000, 1600);
      expect(dim.redimensionar).toBe(true);
      expect(dim.largura).toBe(1600);
      expect(dim.altura).toBe(1600);
    });

    it('lanca foto_invalida para dimensoes invalidas (zero ou negativas)', () => {
      expect(() => calcularDimensoesRedimensionamento(0, 100)).toThrowError(ErroProvador);
      expect(() => calcularDimensoesRedimensionamento(-100, 200)).toThrowError(ErroProvador);
      expect(() => calcularDimensoesRedimensionamento(NaN, 200)).toThrowError(ErroProvador);
    });
  });

  describe('carregarImagem', () => {
    const originalCreateImageBitmap = globalThis.createImageBitmap;

    afterEach(() => {
      globalThis.createImageBitmap = originalCreateImageBitmap;
    });

    it('carrega e respeita orientacao EXIF sem redimensionar se <= 1600 px', async () => {
      const mockBitmap = {
        width: 1024,
        height: 768,
        close: vi.fn(),
      } as unknown as ImageBitmap;

      const createImageBitmapMock = vi.fn().mockResolvedValue(mockBitmap);
      globalThis.createImageBitmap = createImageBitmapMock;

      const file = new Blob([new Uint8Array(100)], { type: 'image/jpeg' });
      const resultado = await carregarImagem(file);

      expect(resultado).toBe(mockBitmap);
      expect(createImageBitmapMock).toHaveBeenCalledWith(file, { imageOrientation: 'from-image' });
      expect(mockBitmap.close).not.toHaveBeenCalled();
    });

    it('redimensiona chamando createImageBitmap com dimensoes proporcionais quando > 1600 px', async () => {
      const mockBitmapGrande = {
        width: 3200,
        height: 2400,
        close: vi.fn(),
      } as unknown as ImageBitmap;

      const mockBitmapReduzido = {
        width: 1600,
        height: 1200,
        close: vi.fn(),
      } as unknown as ImageBitmap;

      const createImageBitmapMock = vi
        .fn()
        .mockResolvedValueOnce(mockBitmapGrande)
        .mockResolvedValueOnce(mockBitmapReduzido);

      globalThis.createImageBitmap = createImageBitmapMock;

      const file = new Blob([new Uint8Array(500)], { type: 'image/jpeg' });
      const resultado = await carregarImagem(file);

      expect(resultado).toBe(mockBitmapReduzido);
      expect(mockBitmapGrande.close).toHaveBeenCalledTimes(1);
      expect(createImageBitmapMock).toHaveBeenNthCalledWith(2, file, {
        imageOrientation: 'from-image',
        resizeWidth: 1600,
        resizeHeight: 1200,
        resizeQuality: 'high',
      });
    });

    it('lanca foto_invalida se decodificacao da imagem falhar', async () => {
      globalThis.createImageBitmap = vi.fn().mockRejectedValue(new Error('Invalid image data'));

      const file = new Blob([new Uint8Array([0, 1, 2])], { type: 'image/jpeg' });

      await expect(carregarImagem(file)).rejects.toThrowError(ErroProvador);
      try {
        await carregarImagem(file);
      } catch (err) {
        expect((err as ErroProvador).codigo).toBe('foto_invalida');
      }
    });
  });
});
