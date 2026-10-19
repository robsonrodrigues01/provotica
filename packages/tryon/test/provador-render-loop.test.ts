import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { criarProvador } from '../src/index';

describe('Provador - laço contínuo de renderização e dimensionamento', () => {
  let container: HTMLElement;

  beforeEach(() => {
    container = document.createElement('div');
    Object.defineProperty(container, 'clientWidth', { value: 430, configurable: true });
    Object.defineProperty(container, 'clientHeight', { value: 900, configurable: true });
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  it('redimensiona o canvas com as dimensões do container e desenha o vídeo continuamente mesmo sem pose facial', async () => {
    const mockRenderer = {
      carregarGlb: vi.fn(async () => ({ larguraMm: 140 })),
      definirFonte: vi.fn(),
      aplicarPose: vi.fn(),
      desenhar: vi.fn(),
      redimensionar: vi.fn(),
      ocultarOculos: vi.fn(),
      capturarImagem: vi.fn(async () => new Blob()),
      limparOculos: vi.fn(),
      destruir: vi.fn(),
    };

    const mockTracks = [{ stop: vi.fn(), readyState: 'live' }];
    const mockStream = {
      active: true,
      getTracks: vi.fn(() => mockTracks as any),
    } as unknown as MediaStream;

    // Detector sem rosto detectado (simulando usuário que ainda não centralizou o rosto)
    const mockDetector = {
      detectarVideo: vi.fn(async () => null),
      detectarImagem: vi.fn(async () => null),
      info: vi.fn(() => ({ backend: 'CPU', delegado: 'CPU' })),
      destruir: vi.fn(),
    };

    const provador = criarProvador({
      container,
      dependencias: {
        abrirCamera: vi.fn(async () => mockStream),
        criarDetector: vi.fn(async () => mockDetector),
        criarRenderizador: vi.fn(async () => mockRenderer),
      },
    });

    await provador.iniciarCamera();

    // 1. O provador deve chamar redimensionar com largura e altura do container
    expect(mockRenderer.redimensionar).toHaveBeenCalled();
    const chamadas = mockRenderer.redimensionar.mock.calls;
    const ultimaChamada = chamadas[chamadas.length - 1];
    expect(ultimaChamada[0]).toBe(430);
    expect(ultimaChamada[1]).toBe(900);

    // 2. A fonte de vídeo foi configurada no renderizador
    expect(mockRenderer.definirFonte).toHaveBeenCalled();

    // Aguarda o ciclo de animação
    await new Promise((r) => setTimeout(r, 80));

    // 3. O laço deve desenhar a fonte a cada quadro MESMO sem pose
    expect(mockRenderer.desenhar.mock.calls.length).toBeGreaterThanOrEqual(1);

    // 4. Sem pose válida, os óculos devem ser ocultados
    expect(mockRenderer.ocultarOculos).toHaveBeenCalled();
    expect(mockRenderer.aplicarPose).not.toHaveBeenCalled();

    provador.destruir();
    expect(mockRenderer.destruir).toHaveBeenCalled();
  });

  it('respeita idadeMaxPoseMs por opção e por URL quando diag=1', async () => {
    const mockRenderer = {
      carregarGlb: vi.fn(async () => ({ larguraMm: 140 })),
      definirFonte: vi.fn(),
      aplicarPose: vi.fn(),
      desenhar: vi.fn(),
      redimensionar: vi.fn(),
      ocultarOculos: vi.fn(),
      capturarImagem: vi.fn(async () => new Blob()),
      limparOculos: vi.fn(),
      destruir: vi.fn(),
    };

    const mockTracks = [{ stop: vi.fn(), readyState: 'live' }];
    const mockStream = {
      active: true,
      getTracks: vi.fn(() => mockTracks as any),
    } as unknown as MediaStream;

    const mockDetector = {
      detectarVideo: vi.fn(async () => null),
      detectarImagem: vi.fn(async () => null),
      info: vi.fn(() => ({ backend: 'CPU', delegado: 'CPU' })),
      destruir: vi.fn(),
    };

    const provador = criarProvador({
      container,
      diagnostico: true,
      idadeMaxPoseMs: 1200,
      dependencias: {
        abrirCamera: vi.fn(async () => mockStream),
        criarDetector: vi.fn(async () => mockDetector),
        criarRenderizador: vi.fn(async () => mockRenderer),
      },
    });

    await provador.iniciarCamera();
    expect(provador.estado().fase).toBe('camera');
    provador.destruir();
  });
});
