import { describe, it, expect, vi } from 'vitest';
import {
  filtrarArmacoesCom3D,
  processarModoEmVoce,
  revogarMiniaturas,
  ErroModoEmVoce,
  type ArmacaoParaModoEmVoce,
  type DependenciasModoEmVoce,
  type ProgressoModoEmVoce,
} from '@/lib/modo-em-voce';

function criarDependenciasMock(opcoes?: {
  semRosto?: boolean;
  falharGlbUrl?: string;
  aoCarregarGlb?: (url: string) => Promise<void> | void;
}): {
  deps: DependenciasModoEmVoce;
  destruicoes: { detector: number; renderizador: number; bitmap: number };
  urlsRevogadas: string[];
  glbsCarregados: string[];
} {
  const destruicoes = { detector: 0, renderizador: 0, bitmap: 0 };
  const urlsRevogadas: string[] = [];
  const glbsCarregados: string[] = [];
  let contadorUrl = 0;

  const bitmapFake = {
    width: 640,
    height: 480,
    close: () => {
      destruicoes.bitmap += 1;
    },
  } as unknown as ImageBitmap;

  const pontosValidos = new Float32Array(478 * 3);
  pontosValidos[0] = 0.5;

  const deps: DependenciasModoEmVoce = {
    carregarImagem: vi.fn(async () => bitmapFake),
    criarDetector: vi.fn(async () => ({
      detectarImagem: vi.fn(async () =>
        opcoes?.semRosto
          ? null
          : {
              pontos: pontosValidos,
              matriz: new Float32Array(16),
              larguraFrame: 640,
              alturaFrame: 480,
              instanteMs: 0,
              inferenciaMs: 12,
            }
      ),
      destruir: () => {
        destruicoes.detector += 1;
      },
    })),
    montarPoseCabeca: vi.fn(() =>
      opcoes?.semRosto
        ? null
        : {
            posicao: [320, 240, 0] as [number, number, number],
            rotacao: [0, 0, 0, 1] as [number, number, number, number],
            escala: 1,
            instanteMs: 0,
          }
    ),
    criarRenderizador: vi.fn(async () => ({
      definirFonte: vi.fn(),
      carregarGlb: vi.fn(async (url: string) => {
        glbsCarregados.push(url);
        if (opcoes?.aoCarregarGlb) {
          await opcoes.aoCarregarGlb(url);
        }
        if (opcoes?.falharGlbUrl && url === opcoes.falharGlbUrl) {
          throw new Error('GLB corrompido');
        }
        return { larguraMm: 140 };
      }),
      aplicarPose: vi.fn(),
      desenhar: vi.fn(),
      capturarImagem: vi.fn(async () => new Blob(['fake-jpg'], { type: 'image/jpeg' })),
      destruir: () => {
        destruicoes.renderizador += 1;
      },
    })),
    criarObjectUrl: vi.fn(() => {
      contadorUrl += 1;
      return `blob:http://localhost/miniatura-${contadorUrl}`;
    }),
    revogarObjectUrl: vi.fn((url: string) => {
      urlsRevogadas.push(url);
    }),
  };

  return { deps, destruicoes, urlsRevogadas, glbsCarregados };
}

describe('Modo Em Você — motor local de processamento em lote', () => {
  const catalogoExemplo: ArmacaoParaModoEmVoce[] = [
    { id: 'arm-1', nome: 'Clássico Preto', urlGlb: '/api/arquivos/arm-1.glb', larguraMm: 138 },
    { id: 'arm-2', nome: 'Esportivo Sem 3D', urlGlb: null },
    { id: 'arm-3', nome: 'Retrô Tartaruga', urlGlb: '/api/arquivos/arm-3.glb', larguraMm: 142 },
  ];

  it('filtra apenas Armações com 3D pronto', () => {
    const elegiveis = filtrarArmacoesCom3D(catalogoExemplo);
    expect(elegiveis.map((a) => a.id)).toEqual(['arm-1', 'arm-3']);
  });

  it('processa localmente apenas Armações com 3D pronto, emite progresso incremental e libera recursos', async () => {
    const { deps, destruicoes, glbsCarregados } = criarDependenciasMock();
    const foto = new Blob(['foto-rosto'], { type: 'image/jpeg' });
    const eventos: ProgressoModoEmVoce[] = [];

    const resultado = await processarModoEmVoce({
      foto,
      armacoes: catalogoExemplo,
      aoProgresso: (p) => eventos.push({ ...p }),
      dependencias: deps,
    });

    expect(resultado.cancelado).toBe(false);
    expect(resultado.total).toBe(2);
    expect(resultado.aplicadas).toBe(2);
    expect(glbsCarregados).toEqual([
      '/api/arquivos/arm-1.glb',
      '/api/arquivos/arm-3.glb',
    ]);
    expect(Object.keys(resultado.miniaturas)).toEqual(['arm-1', 'arm-3']);
    expect(resultado.miniaturas['arm-2']).toBeUndefined();
    expect(resultado.miniaturas['arm-1']).toMatch(/^blob:/);
    expect(resultado.fotoPreviewUrl).toMatch(/^blob:/);

    expect(eventos).toEqual([
      expect.objectContaining({ processadas: 0, total: 2, percentual: 0 }),
      expect.objectContaining({ processadas: 1, total: 2, percentual: 50 }),
      expect.objectContaining({ processadas: 2, total: 2, percentual: 100 }),
    ]);

    expect(destruicoes).toEqual({ detector: 1, renderizador: 1, bitmap: 1 });
  });

  it('interrompe o processamento ao cancelar via AbortSignal, revoga URLs parciais e libera recursos', async () => {
    const controller = new AbortController();
    const { deps, destruicoes, urlsRevogadas, glbsCarregados } = criarDependenciasMock({
      aoCarregarGlb: async (url) => {
        if (url === '/api/arquivos/arm-1.glb') {
          controller.abort();
        }
      },
    });
    const foto = new Blob(['foto-rosto'], { type: 'image/jpeg' });

    const resultado = await processarModoEmVoce({
      foto,
      armacoes: catalogoExemplo,
      signal: controller.signal,
      dependencias: deps,
    });

    expect(resultado.cancelado).toBe(true);
    expect(glbsCarregados).toEqual(['/api/arquivos/arm-1.glb']);
    expect(resultado.aplicadas).toBe(0);
    expect(resultado.miniaturas).toEqual({});
    expect(urlsRevogadas.length).toBeGreaterThanOrEqual(1);
    expect(destruicoes).toEqual({ detector: 1, renderizador: 1, bitmap: 1 });
  });

  it('lança ErroModoEmVoce com código sem_rosto quando nenhum rosto é detectado na foto', async () => {
    const { deps, destruicoes } = criarDependenciasMock({ semRosto: true });
    const foto = new Blob(['foto-sem-rosto'], { type: 'image/jpeg' });

    await expect(
      processarModoEmVoce({
        foto,
        armacoes: catalogoExemplo,
        dependencias: deps,
      })
    ).rejects.toMatchObject({
      name: 'ErroModoEmVoce',
      codigo: 'sem_rosto',
    });

    expect(destruicoes.detector).toBe(1);
    expect(destruicoes.bitmap).toBe(1);
    expect(destruicoes.renderizador).toBe(0);
  });

  it('continua aplicando as demais Armações se um único GLB falhar', async () => {
    const { deps } = criarDependenciasMock({
      falharGlbUrl: '/api/arquivos/arm-1.glb',
    });
    const foto = new Blob(['foto-rosto'], { type: 'image/jpeg' });

    const resultado = await processarModoEmVoce({
      foto,
      armacoes: catalogoExemplo,
      dependencias: deps,
    });

    expect(resultado.cancelado).toBe(false);
    expect(resultado.total).toBe(2);
    expect(resultado.aplicadas).toBe(1);
    expect(resultado.miniaturas['arm-1']).toBeUndefined();
    expect(resultado.miniaturas['arm-3']).toMatch(/^blob:/);
  });

  it('revogarMiniaturas revoga todas as URLs blob sem falhar com entradas vazias', () => {
    const revogadas: string[] = [];
    revogarMiniaturas(
      ['blob:http://localhost/1', '', 'https://exemplo.com/ignorar', 'blob:http://localhost/2'],
      (url) => revogadas.push(url)
    );
    expect(revogadas).toEqual(['blob:http://localhost/1', 'blob:http://localhost/2']);
  });

  it('lança ErroModoEmVoce com código sem_armacoes_3d quando o catálogo não tem Armações com 3D pronto', async () => {
    const { deps } = criarDependenciasMock();
    const foto = new Blob(['foto-rosto'], { type: 'image/jpeg' });

    await expect(
      processarModoEmVoce({
        foto,
        armacoes: [{ id: 'sem-3d', nome: 'Esportivo Sem 3D', urlGlb: null }],
        dependencias: deps,
      })
    ).rejects.toMatchObject({
      name: 'ErroModoEmVoce',
      codigo: 'sem_armacoes_3d',
    });
  });

  it('lança ErroModoEmVoce com código foto_invalida quando a foto não pode ser decodificada', async () => {
    const { deps } = criarDependenciasMock();
    deps.carregarImagem = vi.fn(async () => {
      throw new Error('decode failed');
    });
    const foto = new Blob(['nao-eh-imagem'], { type: 'text/plain' });

    await expect(
      processarModoEmVoce({
        foto,
        armacoes: catalogoExemplo,
        dependencias: deps,
      })
    ).rejects.toMatchObject({
      name: 'ErroModoEmVoce',
      codigo: 'foto_invalida',
    });
  });

  it('retorna cancelado imediatamente quando o AbortSignal já está abortado antes de iniciar', async () => {
    const controller = new AbortController();
    controller.abort();
    const { deps } = criarDependenciasMock();
    const foto = new Blob(['foto-rosto'], { type: 'image/jpeg' });

    const resultado = await processarModoEmVoce({
      foto,
      armacoes: catalogoExemplo,
      signal: controller.signal,
      dependencias: deps,
    });

    expect(resultado.cancelado).toBe(true);
    expect(deps.carregarImagem).not.toHaveBeenCalled();
    expect(deps.criarDetector).not.toHaveBeenCalled();
    expect(deps.criarRenderizador).not.toHaveBeenCalled();
  });
});
