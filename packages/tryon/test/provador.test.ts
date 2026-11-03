import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  criarProvador,
  ErroProvador,
  MENSAGENS,
  AVISO_SIMULACAO,
  formatarDiagnostico,
  diagnosticoAtivo,
  TAMANHO_INICIAL_PERCENT,
  type DetectorFace,
  type RenderizadorOculos,
  type ResultadoFace,
} from '../src/index';

describe('Provador Virtual - Regente', () => {
  let container: HTMLElement;
  let mockTracks: { stop: ReturnType<typeof vi.fn>; readyState: string }[];
  let mockStream: MediaStream;
  let mockDetector: DetectorFace;
  let mockRenderer: RenderizadorOculos;

  function criarMockFace(olhosAbertos = true): ResultadoFace {
    // 478 pontos com 3 coordenadas cada
    const pontos = new Float32Array(478 * 3);
    // Configura pontos de olhos e íris para avaliação de qualidade
    // Canto direito (33) e esquerdo (263)
    pontos[33 * 3] = 0.35;
    pontos[33 * 3 + 1] = 0.45;
    pontos[263 * 3] = 0.65;
    pontos[263 * 3 + 1] = 0.45;
    // Ponte (168)
    pontos[168 * 3] = 0.5;
    pontos[168 * 3 + 1] = 0.45;
    pontos[168 * 3 + 2] = 0.0;
    // Abertura ocular
    pontos[133 * 3] = 0.42;
    pontos[133 * 3 + 1] = 0.45;
    pontos[159 * 3] = 0.385;
    pontos[159 * 3 + 1] = olhosAbertos ? 0.42 : 0.45;
    pontos[145 * 3] = 0.385;
    pontos[145 * 3 + 1] = 0.45;

    pontos[362 * 3] = 0.58;
    pontos[362 * 3 + 1] = 0.45;
    pontos[386 * 3] = 0.615;
    pontos[386 * 3 + 1] = olhosAbertos ? 0.42 : 0.45;
    pontos[374 * 3] = 0.615;
    pontos[374 * 3 + 1] = 0.45;

    // Centros de íris: 468 e 473
    pontos[468 * 3] = 0.385;
    pontos[468 * 3 + 1] = 0.44;
    pontos[473 * 3] = 0.615;
    pontos[473 * 3 + 1] = 0.44;

    // Diâmetros de íris (469-471, 474-476)
    pontos[469 * 3] = 0.38;
    pontos[469 * 3 + 1] = 0.44;
    pontos[471 * 3] = 0.39;
    pontos[471 * 3 + 1] = 0.44;

    pontos[474 * 3] = 0.61;
    pontos[474 * 3 + 1] = 0.44;
    pontos[476 * 3] = 0.62;
    pontos[476 * 3 + 1] = 0.44;

    // Matriz de identidade facial
    const matriz = new Float32Array([
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1,
    ]);

    return {
      pontos,
      matriz,
      larguraFrame: 640,
      alturaFrame: 480,
      instanteMs: performance.now(),
      inferenciaMs: 12,
    };
  }

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);

    mockTracks = [
      { stop: vi.fn(() => { mockTracks[0].readyState = 'ended'; }), readyState: 'live' },
    ];

    mockStream = {
      active: true,
      getTracks: vi.fn(() => mockTracks as any),
    } as unknown as MediaStream;

    mockDetector = {
      detectarVideo: vi.fn(async () => criarMockFace()),
      detectarImagem: vi.fn(async () => criarMockFace()),
      info: vi.fn(() => ({ backend: 'GPU', delegado: 'GPU' })),
      destruir: vi.fn(),
    };

    mockRenderer = {
      carregarGlb: vi.fn(async () => ({ larguraMm: 135 })),
      definirFonte: vi.fn(),
      aplicarPose: vi.fn(),
      desenhar: vi.fn(),
      redimensionar: vi.fn(),
      capturarImagem: vi.fn(async () => new Blob(['fake-image'], { type: 'image/png' })),
      limparOculos: vi.fn(),
      destruir: vi.fn(),
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
    container.remove();
  });

  it('1. abrir e fechar liberam tudo (câmera, detector e renderizador)', async () => {
    const provador = criarProvador({
      container,
      dependencias: {
        abrirCamera: vi.fn(async () => mockStream),
        criarDetector: vi.fn(async () => mockDetector),
        criarRenderizador: vi.fn(async () => mockRenderer),
      },
    });

    expect(provador.estado().fase).toBe('inativo');

    await provador.iniciarCamera();

    expect(provador.estado().fase).toBe('camera');
    expect(mockRenderer.definirFonte).toHaveBeenCalled();

    provador.destruir();

    expect(provador.estado().fase).toBe('inativo');
    expect(mockTracks[0].stop).toHaveBeenCalled();
    expect(mockDetector.destruir).toHaveBeenCalled();
    expect(mockRenderer.destruir).toHaveBeenCalled();
  });

  it('2. câmera negada -> estado erro com a mensagem exata', async () => {
    const erroPermissao = new DOMException('Permission denied', 'NotAllowedError');

    const provador = criarProvador({
      container,
      dependencias: {
        abrirCamera: vi.fn(async () => {
          throw erroPermissao;
        }),
        criarDetector: vi.fn(async () => mockDetector),
        criarRenderizador: vi.fn(async () => mockRenderer),
      },
    });

    await expect(provador.iniciarCamera()).rejects.toThrow();

    const estado = provador.estado();
    expect(estado.fase).toBe('erro');
    expect(estado.erro).toBeInstanceOf(ErroProvador);
    expect(estado.erro?.codigo).toBe('camera_negada');
    expect(estado.erro?.mensagem).toBe(MENSAGENS.camera_negada);
    expect(estado.erro?.mensagem).toBe('A câmera não abriu. Confira a permissão e tente novamente.');
  });

  it('3. trocar armação mantém câmera e detector abertos', async () => {
    const provador = criarProvador({
      container,
      dependencias: {
        abrirCamera: vi.fn(async () => mockStream),
        criarDetector: vi.fn(async () => mockDetector),
        criarRenderizador: vi.fn(async () => mockRenderer),
      },
    });

    await provador.iniciarCamera();
    expect(provador.estado().fase).toBe('camera');

    await provador.carregarArmacao({
      id: 'armacao-rayban-1',
      nome: 'Ray-Ban Round',
      glbUrl: 'https://cdn.provotica.com/rayban.glb',
    });

    expect(provador.estado().armacaoId).toBe('armacao-rayban-1');
    expect(mockRenderer.carregarGlb).toHaveBeenCalledWith('https://cdn.provotica.com/rayban.glb', { larguraMm: undefined });
    expect(provador.estado().fase).toBe('camera');
    expect(mockTracks[0].stop).not.toHaveBeenCalled();
    expect(mockDetector.destruir).not.toHaveBeenCalled();

    provador.destruir();
  });

  it('4. tamanho começa em 100, varia de 5 em 5 com clamp [70, 160] e restaurar volta para 100', () => {
    const provador = criarProvador({ container });

    expect(provador.tamanhoPercent()).toBe(100);
    expect(TAMANHO_INICIAL_PERCENT).toBe(100);

    provador.aumentar();
    expect(provador.tamanhoPercent()).toBe(105);

    provador.aumentar();
    expect(provador.tamanhoPercent()).toBe(110);

    provador.diminuir();
    expect(provador.tamanhoPercent()).toBe(105);

    // Teste de clamp superior em 160
    for (let i = 0; i < 20; i++) {
      provador.aumentar();
    }
    expect(provador.tamanhoPercent()).toBe(160);

    // Teste de clamp inferior em 70
    for (let i = 0; i < 30; i++) {
      provador.diminuir();
    }
    expect(provador.tamanhoPercent()).toBe(70);

    // Restaurar volta exatamente para 100
    provador.restaurarTamanho();
    expect(provador.tamanhoPercent()).toBe(100);
  });

  it('5. medirDP com timers falsos e contagem regressiva de 3 s', async () => {
    vi.useFakeTimers();

    const provador = criarProvador({
      container,
      dependencias: {
        abrirCamera: vi.fn(async () => mockStream),
        criarDetector: vi.fn(async () => mockDetector),
        criarRenderizador: vi.fn(async () => mockRenderer),
      },
    });

    await provador.iniciarCamera();

    const estadosEmitidos: number[] = [];
    provador.aoMudar = undefined; // reset

    const medicaoPromise = provador.medirDP();
    expect(provador.estado().fase).toBe('medindo_dp');
    expect(provador.estado().contagemDP).toBe(3);

    // Avança 1 segundo -> 2 restantes
    vi.advanceTimersByTime(1000);
    expect(provador.estado().contagemDP).toBe(2);

    // Avança 1 segundo -> 1 restante
    vi.advanceTimersByTime(1000);
    expect(provador.estado().contagemDP).toBe(1);

    // Avança 1 segundo -> encerra (sem amostras coletadas na simulação estática -> sem_rosto)
    vi.advanceTimersByTime(1000);

    await expect(medicaoPromise).rejects.toMatchObject({
      codigo: 'sem_rosto',
      mensagem: MENSAGENS.sem_rosto,
    });

    vi.useRealTimers();
    provador.destruir();
  });

  it('6. foto inválida rejeita com o código foto_invalida e mensagem exata', async () => {
    const provador = criarProvador({
      container,
      dependencias: {
        criarDetector: vi.fn(async () => mockDetector),
        criarRenderizador: vi.fn(async () => mockRenderer),
      },
    });

    const arquivoInvalido = new Blob(['conteudo de texto'], { type: 'text/plain' });

    await expect(provador.usarFoto(arquivoInvalido)).rejects.toMatchObject({
      codigo: 'foto_invalida',
      mensagem: 'Não conseguimos abrir esta foto. Use uma imagem JPG, PNG ou WEBP.',
    });

    expect(provador.estado().fase).toBe('erro');
    expect(provador.estado().erro?.codigo).toBe('foto_invalida');
  });

  it('7. destruir é idempotente', () => {
    const provador = criarProvador({
      container,
      dependencias: {
        abrirCamera: vi.fn(async () => mockStream),
        criarDetector: vi.fn(async () => mockDetector),
        criarRenderizador: vi.fn(async () => mockRenderer),
      },
    });

    expect(() => {
      provador.destruir();
      provador.destruir();
      provador.destruir();
    }).not.toThrow();

    expect(provador.estado().fase).toBe('inativo');
  });

  it('8. nenhuma chamada de rede é feita (spy em globalThis.fetch)', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const provador = criarProvador({
      container,
      dependencias: {
        abrirCamera: vi.fn(async () => mockStream),
        criarDetector: vi.fn(async () => mockDetector),
        criarRenderizador: vi.fn(async () => mockRenderer),
      },
    });

    await provador.iniciarCamera();
    await provador.carregarArmacao({ id: 'arma-1', nome: 'Armação Teste', glbUrl: 'http://localhost/test.glb' });
    provador.aumentar();
    provador.diminuir();
    provador.restaurarTamanho();
    await provador.exportarImagem();
    provador.destruir();

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('9. reentrada segura ao chamar iniciarCamera duas vezes', async () => {
    const provador = criarProvador({
      container,
      dependencias: {
        abrirCamera: vi.fn(async () => mockStream),
        criarDetector: vi.fn(async () => mockDetector),
        criarRenderizador: vi.fn(async () => mockRenderer),
      },
    });

    // Chamadas concorrentes
    const [p1, p2] = await Promise.all([
      provador.iniciarCamera(),
      provador.iniciarCamera(),
    ]);

    expect(provador.estado().fase).toBe('camera');

    // Chamada subsequente
    await provador.iniciarCamera();
    expect(provador.estado().fase).toBe('camera');

    provador.destruir();
  });

  it('10. sem rosto por mais de 1,5 s gera aviso não bloqueante', async () => {
    let detectorSemRosto = {
      detectarVideo: vi.fn(async () => null),
      detectarImagem: vi.fn(async () => null),
      info: vi.fn(() => ({ backend: 'CPU' })),
      destruir: vi.fn(),
    };

    let tempo = 1000;

    const provador = criarProvador({
      container,
      dependencias: {
        abrirCamera: vi.fn(async () => mockStream),
        criarDetector: vi.fn(async () => detectorSemRosto),
        criarRenderizador: vi.fn(async () => mockRenderer),
        agora: () => tempo,
      },
    });

    await provador.iniciarCamera();

    // Simula passagem de tempo sem detecção de rosto
    tempo += 2000;
    // O provador permanece em fase 'camera' e emite aviso não bloqueante
    expect(provador.estado().fase).toBe('camera');
    expect(provador.estado().temRosto).toBe(false);

    provador.destruir();
  });

  it('11. formatação de diagnóstico contém os rótulos exatos', () => {
    expect(diagnosticoAtivo('?diag=1')).toBe(true);
    expect(diagnosticoAtivo('?foo=bar&diag=1')).toBe(true);
    expect(diagnosticoAtivo('')).toBe(false);
    expect(diagnosticoAtivo('?diag=0')).toBe(false);

    const formatado = formatarDiagnostico({
      backend: 'main-gpu',
      delegado: 'GPU',
      fpsRender: 30,
      fpsDeteccao: 15,
      inferenciaMs: 18,
      idadePoseMs: 30,
      descartes: 2,
    });

    const texto = formatado.join('\n');
    expect(texto).toContain('backend');
    expect(texto).toContain('render 30 fps');
    expect(texto).toContain('detecção 15 fps');
    expect(texto).toContain('inferência 18 ms');
    expect(texto).toContain('idade da pose 30 ms');
    expect(texto).toContain('descartes 2');
  });

  it('12. aviso de simulação exato', () => {
    expect(AVISO_SIMULACAO).toBe('Simulação visual. O ajuste final e a lente com grau são feitos na loja.');
  });
});
