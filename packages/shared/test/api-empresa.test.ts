import { describe, expect, it } from 'vitest';
import { idInternoJob3d, idPublicoJob3d, normalizarDominio, validarSku } from '../src/index';

describe('contrato publico da API', () => {
  it('o id publico do job volta para o uuid, e qualquer outra forma e recusada', () => {
    const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
    expect(idPublicoJob3d(id)).toBe('job_0f8fad5bd9cb469fa16570867728950e');
    expect(idInternoJob3d(idPublicoJob3d(id))).toBe(id);
    for (const ruim of [id, 'job_8f2a', `${idPublicoJob3d(id)}0`, "job_' OR 1=1"]) expect(idInternoJob3d(ruim)).toBeNull();
  });

  it('aceita SKU com ponto e espaco, recusa o que nao cabe na URL', () => {
    for (const bom of ['ARM-0042', 'RB 3025.001', 'Óculos+1']) expect(validarSku(bom)).toBe(true);
    for (const ruim of ['', ' A', 'a/b', 'a\\b', '..', 'a\nb', 'x'.repeat(101)]) expect(validarSku(ruim)).toBe(false);
  });

  it('normaliza o dominio da allowlist', () => {
    expect(normalizarDominio(' Loja.Exemplo.com.br ')).toBe('loja.exemplo.com.br');
    for (const ruim of ['https://a.com', 'a.com/x', 'a.com:80', 'localhost', '10.0.0.1', '*.a.com']) {
      expect(normalizarDominio(ruim)).toBeNull();
    }
  });
});
