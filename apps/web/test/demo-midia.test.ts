import { describe, expect, it } from 'vitest';
import { urlDaMidiaDemo } from '../app/(marketing)/demo/midia';

describe('mídia da demonstração pública', () => {
  it('não publica o endereço local do arquivo em produção', () => {
    expect(urlDaMidiaDemo('http://app.localhost:3000/api/arquivos/armacao.glb', true)).toBeUndefined();
    expect(urlDaMidiaDemo('https://app.localhost/api/arquivos/armacao.glb', true)).toBeUndefined();
    expect(urlDaMidiaDemo('https://127.0.0.1/armacao.glb', true)).toBeUndefined();
  });

  it('preserva o arquivo por HTTPS e permite armazenamento local em dev', () => {
    expect(urlDaMidiaDemo('https://assets.example.test/armacao.glb', true)).toBe('https://assets.example.test/armacao.glb');
    expect(urlDaMidiaDemo('http://app.localhost:3000/armacao.glb', false)).toBe('http://app.localhost:3000/armacao.glb');
  });

  it('rejeita formatos inválidos e credenciais embutidas', () => {
    expect(urlDaMidiaDemo('sem-url', true)).toBeUndefined();
    expect(urlDaMidiaDemo('https://usuario:senha@assets.example.test/armacao.glb', true)).toBeUndefined();
  });
});
