import { describe, expect, it } from 'vitest';
import { primeirosPassos } from '../src/primeiros-passos';

const c = (status: string, fotosCapturadas = 0) => ({ status, fotosCapturadas });

describe('primeirosPassos', () => {
  it('loja nova: nada feito, o primeiro passo e ativar o plano', () => {
    const r = primeirosPassos({ planoAtivo: false, cadastros: [] });
    expect(r.total).toBe(4);
    expect(r.concluidos).toBe(0);
    expect(r.completo).toBe(false);
    expect(r.atual?.chave).toBe('plano');
    expect(r.passos.map((p) => p.chave)).toEqual(['plano', 'armacao', 'tres_d', 'publicar']);
  });

  it('plano ativo leva ao cadastro da primeira armacao', () => {
    const r = primeirosPassos({ planoAtivo: true, cadastros: [] });
    expect(r.concluidos).toBe(1);
    expect(r.atual?.chave).toBe('armacao');
  });

  it('rascunho ainda nao conta como armacao cadastrada', () => {
    expect(primeirosPassos({ planoAtivo: true, cadastros: [c('rascunho', 3)] }).atual?.chave).toBe('armacao');
    expect(primeirosPassos({ planoAtivo: true, cadastros: [c('refazer_foto', 5)] }).atual?.chave).toBe('armacao');
  });

  it('com fotos e ficha prontas, o proximo passo e gerar o 3D', () => {
    const r = primeirosPassos({ planoAtivo: true, cadastros: [c('fotos_ok', 5)] });
    expect(r.concluidos).toBe(2);
    expect(r.atual?.chave).toBe('tres_d');
  });

  it('3D pronto leva a publicar; publicada completa tudo', () => {
    expect(primeirosPassos({ planoAtivo: true, cadastros: [c('pronta', 5)] }).atual?.chave).toBe('publicar');
    const fim = primeirosPassos({ planoAtivo: true, cadastros: [c('publicada', 5)] });
    expect(fim.completo).toBe(true);
    expect(fim.concluidos).toBe(4);
    expect(fim.atual).toBeNull();
  });

  it('cada passo aponta para a tela onde ele se resolve', () => {
    const r = primeirosPassos({ planoAtivo: false, cadastros: [] });
    expect(Object.fromEntries(r.passos.map((p) => [p.chave, p.href]))).toEqual({
      plano: '/painel/contratar',
      armacao: '/painel/armacoes',
      tres_d: '/painel/armacoes',
      publicar: '/painel/armacoes?filtro=prontas',
    });
  });
});
