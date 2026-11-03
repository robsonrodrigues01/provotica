import { describe, expect, it } from 'vitest';
import {
  AVISOS_QUALIDADE,
  AvisadorQualidade,
  classificarQualidade,
  larguraDoRosto,
} from '../../src/render/avisos-qualidade';

describe('classificarQualidade', () => {
  it('sem problema devolve null', () => {
    expect(classificarQualidade({ luminancia: 0.5, larguraRosto: 0.4 })).toBeNull();
  });
  it('detecta pouca e muita luz', () => {
    expect(classificarQualidade({ luminancia: 0.05, larguraRosto: 0.4 })).toBe('pouca_luz');
    expect(classificarQualidade({ luminancia: 0.95, larguraRosto: 0.4 })).toBe('muita_luz');
  });
  it('detecta rosto longe e perto, antes da luz', () => {
    expect(classificarQualidade({ luminancia: 0.05, larguraRosto: 0.1 })).toBe('rosto_longe');
    expect(classificarQualidade({ luminancia: 0.5, larguraRosto: 0.9 })).toBe('rosto_perto');
  });
  it('ignora medidas ainda desconhecidas', () => {
    expect(classificarQualidade({ luminancia: null, larguraRosto: null })).toBeNull();
  });
});

describe('larguraDoRosto', () => {
  it('le as bordas 234 e 454', () => {
    const p = new Float32Array(478 * 3);
    p[234 * 3] = 0.3;
    p[454 * 3] = 0.7;
    expect(larguraDoRosto(p)).toBeCloseTo(0.4, 5);
  });
  it('devolve null com poucos pontos', () => {
    expect(larguraDoRosto(new Float32Array(30))).toBeNull();
  });
});

describe('AvisadorQualidade', () => {
  const escuro = { luminancia: 0.05, larguraRosto: 0.4 };
  const bom = { luminancia: 0.5, larguraRosto: 0.4 };

  it('so mostra depois de leituras seguidas', () => {
    const a = new AvisadorQualidade(3, 3);
    expect(a.atualizar(escuro)).toBeNull();
    expect(a.atualizar(escuro)).toBeNull();
    expect(a.atualizar(escuro)).toBe('pouca_luz');
  });
  it('uma leitura boa isolada nao apaga o aviso', () => {
    const a = new AvisadorQualidade(2, 3);
    a.atualizar(escuro);
    a.atualizar(escuro);
    expect(a.atualizar(bom)).toBe('pouca_luz');
    expect(a.atualizar(bom)).toBe('pouca_luz');
    expect(a.atualizar(bom)).toBeNull();
  });
  it('oscilar nao mostra aviso', () => {
    const a = new AvisadorQualidade(3, 3);
    for (let i = 0; i < 10; i++) expect(a.atualizar(i % 2 ? escuro : bom)).toBeNull();
  });
  it('reiniciar limpa tudo', () => {
    const a = new AvisadorQualidade(1, 1);
    expect(a.atualizar(escuro)).toBe('pouca_luz');
    a.reiniciar();
    expect(a.atualizar(bom)).toBeNull();
  });
  it('todo codigo tem mensagem', () => {
    for (const msg of Object.values(AVISOS_QUALIDADE)) expect(msg.length).toBeGreaterThan(5);
  });
});
