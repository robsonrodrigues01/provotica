import { describe, expect, it } from 'vitest';
import {
  POSICOES_FOTO,
  fotosCompletas,
  interpretarMedidas,
  posicoesFaltando,
  proximaPosicao,
  statusDoCadastro,
  validarFichaGuiada,
  validarFichaParcial,
} from '../src/cadastro-guiado';

describe('posicoes das fotos', () => {
  it('sao 5, na ordem da camera guiada', () => {
    expect(POSICOES_FOTO).toEqual(['frente', 'lateral_esquerda', 'lateral_direita', 'tras', 'cima']);
  });

  it('a proxima posicao e a primeira que ainda falta', () => {
    expect(proximaPosicao([])).toBe('frente');
    expect(proximaPosicao(['frente', 'lateral_direita'])).toBe('lateral_esquerda');
    expect(proximaPosicao([...POSICOES_FOTO])).toBeNull();
  });

  it('lista o que falta e diz quando esta completo', () => {
    expect(posicoesFaltando(['frente', 'cima'])).toEqual(['lateral_esquerda', 'lateral_direita', 'tras']);
    expect(fotosCompletas(['frente', 'cima'])).toBe(false);
    expect(fotosCompletas([...POSICOES_FOTO].reverse())).toBe(true);
  });
});

describe('interpretarMedidas', () => {
  it('le o formato gravado na haste', () => {
    expect(interpretarMedidas('52□18 140')).toEqual({ frenteMm: 52, ponteMm: 18, hasteMm: 140 });
    expect(interpretarMedidas('52-18-140')).toEqual({ frenteMm: 52, ponteMm: 18, hasteMm: 140 });
    expect(interpretarMedidas('52 [] 18 145')).toEqual({ frenteMm: 52, ponteMm: 18, hasteMm: 145 });
  });

  it('devolve null quando nao acha as tres medidas', () => {
    expect(interpretarMedidas('RB3025')).toBeNull();
    expect(interpretarMedidas('52 18')).toBeNull();
    expect(interpretarMedidas('')).toBeNull();
  });
});

describe('validarFichaGuiada', () => {
  const ok = {
    marca: 'Ray-Ban',
    modelo: 'RB3025',
    material: 'metal',
    frenteMm: 52,
    ponteMm: 18,
    hasteMm: 140,
  };

  it('aceita a ficha com so o que o motor precisa', () => {
    expect(validarFichaGuiada(ok)).toEqual({ ok: true, erros: {} });
  });

  it('exige marca, modelo, material e as tres medidas', () => {
    const r = validarFichaGuiada({});
    expect(r.ok).toBe(false);
    expect(Object.keys(r.erros).sort()).toEqual(['frenteMm', 'hasteMm', 'marca', 'material', 'modelo', 'ponteMm']);
  });

  it('recusa medidas fora do que existe em armacao', () => {
    const r = validarFichaGuiada({ ...ok, frenteMm: 5, ponteMm: 90, hasteMm: 14 });
    expect(r.ok).toBe(false);
    expect(Object.keys(r.erros).sort()).toEqual(['frenteMm', 'hasteMm', 'ponteMm']);
  });

  it('recusa material desconhecido', () => {
    expect(validarFichaGuiada({ ...ok, material: 'madeira velha' }).erros.material).toBeTruthy();
  });

  it('preco e opcional, mas nao pode ser negativo', () => {
    expect(validarFichaGuiada({ ...ok, precoCentavos: 28900 }).ok).toBe(true);
    expect(validarFichaGuiada({ ...ok, precoCentavos: -1 }).erros.precoCentavos).toBeTruthy();
  });
});

describe('statusDoCadastro', () => {
  const todas = [...POSICOES_FOTO];
  const fichaOk = true;

  it('sem as 5 fotos e rascunho', () => {
    expect(statusDoCadastro({ fotos: ['frente'], fichaOk: false, geracao: null, publicado: false })).toBe('rascunho');
  });

  it('com as 5 fotos e a ficha pronta, aguarda o envio', () => {
    expect(statusDoCadastro({ fotos: todas, fichaOk, geracao: null, publicado: false })).toBe('fotos_ok');
    expect(statusDoCadastro({ fotos: todas, fichaOk: false, geracao: null, publicado: false })).toBe('rascunho');
  });

  it('segue o estado da geracao', () => {
    expect(statusDoCadastro({ fotos: todas, fichaOk, geracao: 'gerando', publicado: false })).toBe('gerando');
    expect(statusDoCadastro({ fotos: todas, fichaOk, geracao: 'falhou', publicado: false })).toBe('refazer_foto');
    expect(statusDoCadastro({ fotos: todas, fichaOk, geracao: 'pronta', publicado: false })).toBe('pronta');
  });

  it('publicado vence quando o 3D esta pronto', () => {
    expect(statusDoCadastro({ fotos: todas, fichaOk, geracao: 'pronta', publicado: true })).toBe('publicada');
  });
});

describe('validarFichaParcial', () => {
  it('nao cobra o que ainda nao foi preenchido', () => {
    expect(validarFichaParcial({ marca: 'Ray-Ban' })).toEqual({ ok: true, erros: {} });
    expect(validarFichaParcial({})).toEqual({ ok: true, erros: {} });
  });

  it('mas recusa o que veio fora do permitido', () => {
    const r = validarFichaParcial({ marca: 'Ray-Ban', frenteMm: 5, material: 'madeira velha' });
    expect(r.ok).toBe(false);
    expect(Object.keys(r.erros).sort()).toEqual(['frenteMm', 'material']);
  });
});
