import type { PoseCabeca, ResultadoFace } from '@provotica/tryon';

export interface ArmacaoParaModoEmVoce {
  id: string;
  nome: string;
  urlGlb: string | null;
  larguraMm?: number | null;
}

export interface ArmacaoElegivelModoEmVoce {
  id: string;
  nome: string;
  urlGlb: string;
  larguraMm?: number;
}

export interface ProgressoModoEmVoce {
  processadas: number;
  total: number;
  percentual: number;
  ultimaMiniatura?: {
    id: string;
    url: string;
  };
}

export interface ResultadoModoEmVoce {
  cancelado: boolean;
  fotoPreviewUrl: string | null;
  miniaturas: Record<string, string>;
  aplicadas: number;
  total: number;
}

export type CodigoErroModoEmVoce =
  | 'foto_invalida'
  | 'sem_rosto'
  | 'sem_armacoes_3d'
  | 'motor_indisponivel';

export class ErroModoEmVoce extends Error {
  readonly codigo: CodigoErroModoEmVoce;

  constructor(codigo: CodigoErroModoEmVoce, mensagem: string) {
    super(mensagem);
    this.name = 'ErroModoEmVoce';
    this.codigo = codigo;
  }
}

export interface DetectorModoEmVoce {
  detectarImagem(bitmap: ImageBitmap): Promise<ResultadoFace | null>;
  destruir(): void;
}

export interface RenderizadorModoEmVoce {
  definirFonte(fonte: CanvasImageSource | null, espelhado?: boolean): void;
  carregarGlb(
    url: string,
    opcoes?: { larguraMm?: number }
  ): Promise<{ larguraMm: number }>;
  aplicarPose(
    pose: PoseCabeca,
    rosto: ResultadoFace | null,
    tamanhoPercent: number
  ): void;
  desenhar(): void;
  capturarImagem(): Promise<Blob>;
  destruir(): void;
}

export interface DependenciasModoEmVoce {
  carregarImagem: (arquivo: Blob) => Promise<ImageBitmap>;
  criarDetector: (opcoes: {
    urlModelo: string;
    urlWasm: string;
    delegado: 'auto' | 'CPU' | 'GPU';
  }) => Promise<DetectorModoEmVoce>;
  montarPoseCabeca: (rosto: ResultadoFace) => PoseCabeca | null;
  criarRenderizador: (
    container: HTMLElement,
    opcoes?: { espelhado?: boolean; pixelRatioMax?: number }
  ) => Promise<RenderizadorModoEmVoce> | RenderizadorModoEmVoce;
  criarObjectUrl?: (blob: Blob) => string;
  revogarObjectUrl?: (url: string) => void;
}

export interface OpcoesProcessarModoEmVoce {
  foto: Blob;
  armacoes: ArmacaoParaModoEmVoce[];
  signal?: AbortSignal;
  aoProgresso?: (progresso: ProgressoModoEmVoce) => void;
  dependencias?: DependenciasModoEmVoce;
}

export function filtrarArmacoesCom3D(
  armacoes: ArmacaoParaModoEmVoce[]
): ArmacaoElegivelModoEmVoce[] {
  return armacoes
    .filter((a): a is ArmacaoParaModoEmVoce & { urlGlb: string } =>
      Boolean(a.urlGlb && a.urlGlb.trim().length > 0)
    )
    .map((a) => ({
      id: a.id,
      nome: a.nome,
      urlGlb: a.urlGlb,
      larguraMm:
        typeof a.larguraMm === 'number' && a.larguraMm > 0
          ? a.larguraMm
          : undefined,
    }));
}

export function revogarMiniaturas(
  urls: Iterable<string | null | undefined>,
  revogarFn: (url: string) => void = (u) => {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(u);
    }
  }
): void {
  for (const url of urls) {
    if (typeof url === 'string' && url.startsWith('blob:')) {
      try {
        revogarFn(url);
      } catch {
        // Ignora erro de revogacao de URL ja liberada
      }
    }
  }
}

async function obterDependenciasPadrao(): Promise<DependenciasModoEmVoce> {
  const tryon = await import('@provotica/tryon');
  return {
    carregarImagem: (arquivo) => tryon.carregarImagem(arquivo),
    criarDetector: (opts) => tryon.criarDetector(opts),
    montarPoseCabeca: (rosto) => tryon.montarPoseCabeca(rosto),
    criarRenderizador: (container, opts) =>
      new tryon.RenderizadorOculos(container, opts),
  };
}

function criarContainerOffscreen(): HTMLElement | null {
  if (typeof document === 'undefined' || !document.body) {
    return null;
  }
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  el.style.position = 'fixed';
  el.style.left = '-9999px';
  el.style.top = '-9999px';
  el.style.width = '480px';
  el.style.height = '360px';
  el.style.pointerEvents = 'none';
  el.style.opacity = '0';
  document.body.appendChild(el);
  return el;
}

export async function processarModoEmVoce(
  opcoes: OpcoesProcessarModoEmVoce
): Promise<ResultadoModoEmVoce> {
  const elegiveis = filtrarArmacoesCom3D(opcoes.armacoes);
  const total = elegiveis.length;

  if (total === 0) {
    throw new ErroModoEmVoce(
      'sem_armacoes_3d',
      'Nenhuma armação com 3D pronto disponível neste catálogo.'
    );
  }

  const deps = opcoes.dependencias ?? (await obterDependenciasPadrao());
  const criarUrl =
    deps.criarObjectUrl ?? ((blob: Blob) => URL.createObjectURL(blob));
  const revogarUrl =
    deps.revogarObjectUrl ?? ((url: string) => URL.revokeObjectURL(url));

  const signal = opcoes.signal;
  const miniaturas: Record<string, string> = {};
  const urlsCriadas: string[] = [];

  let bitmap: ImageBitmap | null = null;
  let detector: DetectorModoEmVoce | null = null;
  let renderizador: RenderizadorModoEmVoce | null = null;
  let containerOffscreen: HTMLElement | null = null;
  let fotoPreviewUrl: string | null = null;

  const cancelarELimpar = (): ResultadoModoEmVoce => {
    revogarMiniaturas(urlsCriadas, revogarUrl);
    return {
      cancelado: true,
      fotoPreviewUrl: null,
      miniaturas: {},
      aplicadas: 0,
      total,
    };
  };

  try {
    if (signal?.aborted) {
      return cancelarELimpar();
    }

    opcoes.aoProgresso?.({
      processadas: 0,
      total,
      percentual: 0,
    });

    try {
      bitmap = await deps.carregarImagem(opcoes.foto);
    } catch {
      throw new ErroModoEmVoce(
        'foto_invalida',
        'Não conseguimos abrir esta foto. Use uma imagem JPG, PNG ou WEBP.'
      );
    }

    if (signal?.aborted) {
      return cancelarELimpar();
    }

    detector = await deps.criarDetector({
      urlModelo: '/tryon/face_landmarker.task',
      urlWasm: '/tryon/wasm',
      delegado: 'auto',
    });

    if (signal?.aborted) {
      return cancelarELimpar();
    }

    const rosto = await detector.detectarImagem(bitmap);

    if (signal?.aborted) {
      return cancelarELimpar();
    }

    const pose =
      rosto && rosto.pontos && rosto.pontos.length >= 478 * 3
        ? deps.montarPoseCabeca(rosto)
        : null;

    if (!rosto || !pose) {
      throw new ErroModoEmVoce(
        'sem_rosto',
        'Não encontramos um rosto na foto. Tente uma foto de frente, com boa luz e sem óculos.'
      );
    }

    containerOffscreen = criarContainerOffscreen();
    renderizador = await deps.criarRenderizador(
      containerOffscreen ?? ({ clientWidth: 480, clientHeight: 360 } as HTMLElement),
      { espelhado: false, pixelRatioMax: 1 }
    );
    renderizador.definirFonte(bitmap, false);

    fotoPreviewUrl = criarUrl(opcoes.foto);
    urlsCriadas.push(fotoPreviewUrl);

    let aplicadas = 0;

    for (let i = 0; i < elegiveis.length; i += 1) {
      if (signal?.aborted) {
        return cancelarELimpar();
      }

      const armacao = elegiveis[i];
      let ultimaMiniatura: { id: string; url: string } | undefined;

      try {
        await renderizador.carregarGlb(armacao.urlGlb, {
          larguraMm: armacao.larguraMm,
        });

        if (signal?.aborted) {
          return cancelarELimpar();
        }

        renderizador.aplicarPose(pose, rosto, 100);
        renderizador.desenhar();

        const blobMiniatura = await renderizador.capturarImagem();

        if (signal?.aborted) {
          return cancelarELimpar();
        }

        const urlMiniatura = criarUrl(blobMiniatura);
        urlsCriadas.push(urlMiniatura);
        miniaturas[armacao.id] = urlMiniatura;
        aplicadas += 1;
        ultimaMiniatura = { id: armacao.id, url: urlMiniatura };
      } catch {
        // Se uma única armação falhar ao carregar/renderizar o GLB, segue para as demais
      }

      const processadas = i + 1;
      const percentual = Math.round((processadas / total) * 100);
      opcoes.aoProgresso?.({
        processadas,
        total,
        percentual,
        ultimaMiniatura,
      });
    }

    return {
      cancelado: false,
      fotoPreviewUrl,
      miniaturas,
      aplicadas,
      total,
    };
  } catch (err) {
    revogarMiniaturas(urlsCriadas, revogarUrl);
    if (err instanceof ErroModoEmVoce) {
      throw err;
    }
    throw new ErroModoEmVoce(
      'motor_indisponivel',
      'Não foi possível processar a foto neste aparelho. Tente novamente.'
    );
  } finally {
    if (detector) {
      try {
        detector.destruir();
      } catch {}
    }
    if (renderizador) {
      try {
        renderizador.destruir();
      } catch {}
    }
    if (bitmap) {
      try {
        bitmap.close();
      } catch {}
    }
    if (containerOffscreen && containerOffscreen.parentElement) {
      containerOffscreen.parentElement.removeChild(containerOffscreen);
    }
  }
}
