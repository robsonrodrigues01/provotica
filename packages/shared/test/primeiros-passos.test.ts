import { describe, expect, it } from 'vitest';
import { primeirosPassos } from '../src/primeiros-passos';

const c = (status: string, fotosCapturadas = 0, temGlb = false) => ({ status, fotosCapturadas, temGlb });

describe('primeirosPassos', () => {
  it('loja nova: nada feito, o primeiro passo e ativar o plano', () => {
    const r = primeirosPassos({ gerar3d: true, planoAtivo: false, cadastros: [] });
    expect(r.total).toBe(4);
    expect(r.concluidos).toBe(0);
    expect(r.completo).toBe(false);
    expect(r.atual?.chave).toBe('plano');
    expect(r.passos.map((p) => p.chave)).toEqual(['plano', 'armacao', 'tres_d', 'publicar']);
  });

  it('plano ativo leva ao cadastro da primeira armacao', () => {
    const r = primeirosPassos({ gerar3d: true, planoAtivo: true, cadastros: [] });
    expect(r.concluidos).toBe(1);
    expect(r.atual?.chave).toBe('armacao');
  });

  it('rascunho ainda nao conta como armacao cadastrada', () => {
    expect(primeirosPassos({ gerar3d: true, planoAtivo: true, cadastros: [c('rascunho', 3)] }).atual?.chave).toBe('armacao');
    expect(primeirosPassos({ gerar3d: true, planoAtivo: true, cadastros: [c('refazer_foto', 5)] }).atual?.chave).toBe('armacao');
  });

  it('com fotos e ficha prontas, o proximo passo e gerar o 3D', () => {
    const r = primeirosPassos({ gerar3d: true, planoAtivo: true, cadastros: [c('fotos_ok', 5)] });
    expect(r.concluidos).toBe(2);
    expect(r.atual?.chave).toBe('tres_d');
  });

  it('3D pronto leva a publicar; publicada completa tudo', () => {
    expect(primeirosPassos({ gerar3d: true, planoAtivo: true, cadastros: [c('pronta', 5, true)] }).atual?.chave).toBe('publicar');
    const fim = primeirosPassos({ gerar3d: true, planoAtivo: true, cadastros: [c('publicada', 5, true)] });
    expect(fim.completo).toBe(true);
    expect(fim.concluidos).toBe(4);
    expect(fim.atual).toBeNull();
  });

  it('cada passo aponta para a tela onde ele se resolve', () => {
    const r = primeirosPassos({ gerar3d: true, planoAtivo: false, cadastros: [] });
    expect(Object.fromEntries(r.passos.map((p) => [p.chave, p.href]))).toEqual({
      plano: '/painel/contratar',
      armacao: '/painel/armacoes',
      tres_d: '/painel/armacoes',
      publicar: '/painel/armacoes?filtro=prontas',
    });
  });
});

it('com 3D desligado, o cadastro leva à publicação e três passos completam o progresso', () => {
  const passos = (cadastros: ReturnType<typeof c>[]) => primeirosPassos({ gerar3d: false, planoAtivo: true, cadastros });
  expect(passos([])).toMatchObject({ total: 3, concluidos: 1, atual: { chave: 'armacao', href: '/painel/armacoes' } });
  expect(passos([c('fotos_ok', 5)])).toMatchObject({ concluidos: 2, atual: { chave: 'publicar', href: '/painel/armacoes' } });
  expect(passos([c('publicada', 5)])).toMatchObject({ total: 3, concluidos: 3, completo: true, atual: null });
});

it('com 3D ligado, publicação só com fotos não conclui a geração', () => {
  const r = primeirosPassos({ gerar3d: true, planoAtivo: true, cadastros: [c('publicada', 5)] });
  expect(r).toMatchObject({ total: 4, concluidos: 2, completo: false, atual: { chave: 'tres_d', href: '/painel/armacoes' } });
});
