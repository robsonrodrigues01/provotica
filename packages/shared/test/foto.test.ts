import { describe, expect, it } from 'vitest';
import { ehFotoTratada } from '../src/foto';

describe('ehFotoTratada', () => {
  it('reconhece a chave e a URL de foto tratada', () => {
    expect(ehFotoTratada('lojas/abc/tratadas/frente.png')).toBe(true);
    expect(ehFotoTratada('https://s3.test/bucket/lojas/abc/tratadas/frente.png')).toBe(true);
  });
  it('recusa foto comum e valor vazio', () => {
    expect(ehFotoTratada('lojas/abc/fotos/frente.jpg')).toBe(false);
    expect(ehFotoTratada('lojas/abc/fotos/tratadas.png')).toBe(false);
    expect(ehFotoTratada(null)).toBe(false);
  });
});
