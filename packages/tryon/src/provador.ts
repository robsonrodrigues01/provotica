/**
 * @provotica/tryon - provador.ts
 *
 * Orquestrador central do provador virtual (Virtual Try-On).
 * Gerencia ciclo de vida da câmera, detector, filtros temporais e renderizador 3D.
 */

import {
  type Armacao,
  type DependenciasProvador,
  type DetectorFace,
  type EstadoProvador,
  type FaseProvador,
  type OpcoesProvador,
  type PoseCabeca,
  type Provador,
  type RenderizadorOculos,
  type ResultadoFace,
  ErroProvador,
} from './tipos';
import { MENSAGENS } from './mensagens';
import { criarSegmentadorCabelo, segmentarFoto, type SegmentadorCabelo } from './deteccao/cabelo';
import { AVISOS_QUALIDADE, AvisadorQualidade, larguraDoRosto } from './render/avisos-qualidade';
import { ColetorDiagnostico, diagnosticoAtivo, iniciarOverlayDiagnostico } from './diagnostico';
import { CameraFramePump } from './motor/tracking';
import { FiltroPose } from './motor/filtros';
import { MAX_POSE_AGE_MS, PosePresenter } from './motor/apresentacao';
import { CalibracaoDP, avaliarQualidade } from './motor/dp';
import {
  CALIBRACAO_IRIS_MAX_MS,
  EstimadorEscalaIris,
  MIRROR_VIEW_SCALE,
  aplicarEscalaPessoal,
  blendEyeMid,
  eyeMidFromIris,
} from './motor/escala-iris';
import {
  TAMANHO_INICIAL_PERCENT,
  aumentarTamanho,
  diminuirTamanho,
  restaurarTamanho,
} from './motor/tamanho';
import { montarPoseCabeca } from './motor/pose';

export function criarProvador(opcoes: OpcoesProvador): Provador {
  const container = opcoes.container;
  const aoMudar = opcoes.aoMudar;
  const dependencias = opcoes.dependencias;

  let destruido = false;
  let tamanhoAtual = TAMANHO_INICIAL_PERCENT;
  let armacaoAtual: Armacao | null = null;
  let cameraStream: MediaStream | null = null;
  let videoElement: HTMLVideoElement | null = null;
  let framePump: CameraFramePump | null = null;
  let detector: DetectorFace | null = null;
  let renderizador: RenderizadorOculos | null = null;
  let ultimoRostoDetectadoMs = -Infinity;
  let ultimoResultadoFace: ResultadoFace | null = null;
  let iniciandoCameraPromise: Promise<void> | null = null;
  let sessaoCalibracao: CalibracaoDP | null = null;
  let medindoDP = false;
  let animacaoId: number | null = null;
  let resizeObserverContainer: ResizeObserver | null = null;

  const objectUrlsCriadas: string[] = [];
  const bitmapsCriados: ImageBitmap[] = [];
  const filtroPose = new FiltroPose();
  const estimadorIris = new EstimadorEscalaIris();
  let inicioCalibracaoIrisMs: number | null = null;
  let calibradoIris = false;

  const isDiagAtivo = opcoes.diagnostico ?? diagnosticoAtivo();

  // Regra de idade máxima da pose (MAX_POSE_AGE_MS 180 ms por padrão).
  // Configurável via opção idadeMaxPoseMs e via parâmetro de URL ?idadeMaxPose=...
  // SOMENTE quando ?diag=1 está ativo (para testes em máquinas lentas ou virtuais).
  let idadeMaxMs = opcoes.idadeMaxPoseMs ?? MAX_POSE_AGE_MS;
  if (isDiagAtivo && typeof window !== 'undefined' && window.location?.search) {
    const params = new URLSearchParams(window.location.search);
    const paramIdade = params.get('idadeMaxPose');
    if (paramIdade) {
      const parsed = Number(paramIdade);
      if (Number.isFinite(parsed) && parsed > 0) {
        idadeMaxMs = parsed;
      }
    }
  }

  const presenter = new PosePresenter(idadeMaxMs);
  const coletorDiag = new ColetorDiagnostico();

  const agora = dependencias?.agora ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));

  function sincronizarTamanhoContainer() {
    if (!container || !renderizador) return;
    const rect = typeof container.getBoundingClientRect === 'function' ? container.getBoundingClientRect() : null;
    const largura = Math.round(
      container.clientWidth ||
      rect?.width ||
      (typeof window !== 'undefined' ? window.innerWidth : 640)
    );
    const altura = Math.round(
      container.clientHeight ||
      rect?.height ||
      (typeof window !== 'undefined' ? window.innerHeight : 480)
    );
    if (largura > 0 && altura > 0) {
      const dpr = typeof window !== 'undefined'
        ? Math.max(1, Math.min(2, window.devicePixelRatio || 1))
        : 1;
      renderizador.redimensionar(largura, altura, dpr);
    }
  }

  if (typeof ResizeObserver !== 'undefined' && container) {
    resizeObserverContainer = new ResizeObserver(() => {
      sincronizarTamanhoContainer();
    });
    resizeObserverContainer.observe(container);
  }

  const estadoAtual: EstadoProvador = {
    fase: 'inativo',
    tamanhoPercent: tamanhoAtual,
    temRosto: false,
  };

  let removerOverlay: (() => void) | null = null;

  if (isDiagAtivo && container) {
    removerOverlay = iniciarOverlayDiagnostico(container, () => coletorDiag.snapshot(agora()));
  }

  const avisador = new AvisadorQualidade();

  // Cabelo da franja na frente da armacao: desligado por padrao (igual a Otica Sao Jose),
  // pode ser ativado explicitamente com cabelo: true.
  let segmentadorCabelo: SegmentadorCabelo | null = null;
  function obterSegmentadorCabelo(): SegmentadorCabelo | null {
    if (opcoes.cabelo !== true || destruido) return null;
    if (!segmentadorCabelo) {
      segmentadorCabelo = criarSegmentadorCabelo({
        aoFalhar: (m) => console.warn('Provador: cabelo desligado:', m),
      });
    }
    return segmentadorCabelo;
  }

  /** Orienta sobre luz e distancia sem mexer em avisos de erro (sem rosto). */
  function atualizarAvisoQualidade(pontos: ArrayLike<number>) {
    const codigo = avisador.atualizar({
      luminancia: renderizador?.luminanciaAtual?.() ?? null,
      larguraRosto: larguraDoRosto(pontos),
    });
    const texto = codigo ? AVISOS_QUALIDADE[codigo] : undefined;
    if (texto !== estadoAtual.aviso && estadoAtual.temRosto) {
      estadoAtual.aviso = texto;
      notificarMudanca();
    }
  }

  function notificarMudanca() {
    if (destruido) return;
    if (isDiagAtivo) {
      estadoAtual.diag = coletorDiag.snapshot(agora());
    }
    aoMudar?.({ ...estadoAtual });
  }

  async function obterDetector(): Promise<DetectorFace> {
    if (detector) return detector;

    if (dependencias?.criarDetector) {
      detector = await dependencias.criarDetector({
        urlModelo: opcoes.urls?.modelo ?? '/tryon/face_landmarker.task',
        urlWasm: opcoes.urls?.wasm ?? '/tryon/wasm',
        delegado: 'auto',
      });
      const info = detector.info();
      coletorDiag.definirBackend(info.backend, info.delegado ?? 'auto');
      return detector;
    }

    try {
      // Import dinâmico do módulo real quando não injetado
      const mod = await import('./deteccao/detector');
      if (typeof mod.criarDetector === 'function') {
        const inst: DetectorFace = await mod.criarDetector({
          urlModelo: opcoes.urls?.modelo ?? '/tryon/face_landmarker.task',
          urlWasm: opcoes.urls?.wasm ?? '/tryon/wasm',
          delegado: 'auto',
        });
        detector = inst;
        const info = inst.info();
        coletorDiag.definirBackend(info.backend, info.delegado ?? 'auto');
        return inst;
      }
    } catch {
      // Ignora erro e cai na exceção padrão
    }

    throw new ErroProvador('modelo_rastreio_falhou');
  }

  async function obterRenderizador(): Promise<RenderizadorOculos> {
    if (renderizador) {
      sincronizarTamanhoContainer();
      return renderizador;
    }

    if (dependencias?.criarRenderizador) {
      renderizador = await dependencias.criarRenderizador(container);
      sincronizarTamanhoContainer();
      return renderizador;
    }

    try {
      const mod = await import('./render/renderizador');
      if (mod.RenderizadorOculos) {
        const inst: RenderizadorOculos = new mod.RenderizadorOculos(container);
        renderizador = inst;
        sincronizarTamanhoContainer();
        return inst;
      }
    } catch {
      // Ignora erro e cai na exceção padrão
    }

    throw new ErroProvador('glb_falhou');
  }

  async function solicitarCamera(): Promise<MediaStream> {
    if (dependencias?.abrirCamera) {
      try {
        return await dependencias.abrirCamera({ facingMode: 'user', largura: 1280 });
      } catch (err: any) {
        if (err instanceof ErroProvador) {
          throw err;
        }
        const nome = err?.name || '';
        if (nome === 'NotAllowedError' || nome === 'SecurityError' || nome === 'PermissionDeniedError') {
          throw new ErroProvador('camera_negada');
        }
        if (nome === 'NotFoundError' || nome === 'DevicesNotFoundError' || nome === 'OverconstrainedError') {
          throw new ErroProvador('sem_camera');
        }
        if (nome === 'NotReadableError' || nome === 'TrackStartError') {
          throw new ErroProvador('camera_ocupada');
        }
        throw new ErroProvador('camera_negada');
      }
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new ErroProvador('sem_suporte');
    }

    if (typeof window !== 'undefined' && (window as any).isSecureContext === false) {
      const hostname = window.location?.hostname ?? '';
      const seguro = hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.localhost');
      if (!seguro) {
        throw new ErroProvador('contexto_inseguro');
      }
    }

    try {
      return await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
        },
        audio: false,
      });
    } catch (err: any) {
      if (err instanceof ErroProvador) {
        throw err;
      }
      const nome = err?.name || '';
      if (nome === 'NotAllowedError' || nome === 'SecurityError' || nome === 'PermissionDeniedError') {
        throw new ErroProvador('camera_negada');
      }
      if (nome === 'NotFoundError' || nome === 'DevicesNotFoundError' || nome === 'OverconstrainedError') {
        throw new ErroProvador('sem_camera');
      }
      if (nome === 'NotReadableError' || nome === 'TrackStartError') {
        throw new ErroProvador('camera_ocupada');
      }
      throw new ErroProvador('camera_negada');
    }
  }

  function desenharQuadroCamera() {
    if (destruido || estadoAtual.fase !== 'camera' || !renderizador) {
      return;
    }

    // Se o vídeo já carregou metadados mas ainda não tem dados do quadro atual (HAVE_METADATA = 1), aguarda
    if (videoElement && typeof videoElement.readyState === 'number' && videoElement.readyState === 1) {
      return;
    }

    const tAgora = agora();

    // 1. Amostra a pose do presenter (descarta pose velha automaticamente)
    const poseAmostrada = presenter.sample(tAgora);
    const calibrando = inicioCalibracaoIrisMs !== null && !calibradoIris && !estadoAtual.dpMm;

    if (poseAmostrada && ultimoResultadoFace && !calibrando) {
      const eyeMid = estadoAtual.dpMm ?? estimadorIris.eyeMidMm();
      const poseEscalada = aplicarEscalaPessoal(poseAmostrada, eyeMid, MIRROR_VIEW_SCALE);
      renderizador.aplicarPose(poseEscalada, ultimoResultadoFace, tamanhoAtual);
      renderizador.definirCabelo?.(segmentadorCabelo ? segmentadorCabelo.ultima() : null);
    } else {
      if (typeof renderizador.ocultarOculos === 'function') {
        renderizador.ocultarOculos();
      }
    }

    // 2. Sempre desenha a fonte no fundo do canvas a cada quadro
    renderizador.desenhar();

    // 3. Contabiliza FPS real de renderização efetiva
    coletorDiag.renderizado(tAgora);
  }

  function loopRender() {
    if (destruido || estadoAtual.fase !== 'camera') {
      animacaoId = null;
      return;
    }

    desenharQuadroCamera();

    if (typeof requestAnimationFrame === 'function') {
      animacaoId = requestAnimationFrame(loopRender);
    } else {
      animacaoId = setTimeout(loopRender, 1000 / 60) as any;
    }
  }

  function iniciarLoopRender() {
    if (animacaoId !== null) return;
    if (typeof requestAnimationFrame === 'function') {
      animacaoId = requestAnimationFrame(loopRender);
    } else {
      animacaoId = setTimeout(loopRender, 1000 / 60) as any;
    }
  }

  function pararLoopRender() {
    if (animacaoId !== null) {
      if (typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(animacaoId);
      } else {
        clearTimeout(animacaoId as any);
      }
      animacaoId = null;
    }
  }

  async function processarQuadroCamera(inicioMs: number) {
    if (destruido || !videoElement || estadoAtual.fase !== 'camera') {
      return;
    }

    try {
      const det = await obterDetector();
      const resultado = await det.detectarVideo(videoElement, inicioMs);
      const fimInferencia = agora();
      const inferenciaMs = fimInferencia - inicioMs;
      const idadeMs = fimInferencia - inicioMs;

      coletorDiag.detectado(fimInferencia, inferenciaMs, idadeMs);

      if (resultado && resultado.pontos && resultado.pontos.length >= 478 * 3) {
        ultimoRostoDetectadoMs = fimInferencia;
        ultimoResultadoFace = resultado;

        if (!estadoAtual.temRosto) {
          estadoAtual.temRosto = true;
          estadoAtual.aviso = undefined;
          notificarMudanca();
        }

        if (medindoDP && sessaoCalibracao) {
          const qual = typeof avaliarQualidade === 'function'
            ? avaliarQualidade(resultado, resultado.larguraFrame, resultado.alturaFrame)
            : (resultado as any);
          sessaoCalibracao.atualizar(qual, fimInferencia);
        }

        atualizarAvisoQualidade(resultado.pontos);
        if (videoElement) obterSegmentadorCabelo()?.atualizar(videoElement, resultado.pontos, fimInferencia);

        const poseBruta = montarPoseCabeca(resultado);
        if (poseBruta) {
          // Calibracao automatica pela iris (Otica Sao Jose: 15 leituras frontais ou ate 2,5 s)
          const leituraIris = eyeMidFromIris(resultado.pontos, resultado.larguraFrame, resultado.alturaFrame);
          const calibrandoAntes = Boolean(estadoAtual.calibrandoIris);
          if (leituraIris !== null) {
            estimadorIris.registrar(resultado, poseBruta);
            inicioCalibracaoIrisMs ??= fimInferencia;
            if (!calibradoIris && (estimadorIris.pronto || fimInferencia - inicioCalibracaoIrisMs > CALIBRACAO_IRIS_MAX_MS)) {
              calibradoIris = true;
            }
          } else if (inicioCalibracaoIrisMs !== null && fimInferencia - inicioCalibracaoIrisMs > CALIBRACAO_IRIS_MAX_MS) {
            calibradoIris = true;
          }
          const calibrandoAgora = inicioCalibracaoIrisMs !== null && !calibradoIris && !estadoAtual.dpMm;
          if (calibrandoAgora !== calibrandoAntes) {
            estadoAtual.calibrandoIris = calibrandoAgora || undefined;
            notificarMudanca();
          }

          // Filtro temporal One Euro sem qualquer extrapolação
          const poseFiltrada = filtroPose.filtrar(poseBruta);
          presenter.push(poseFiltrada);
        }
      } else {
        // Sem detecção neste quadro
        if (fimInferencia - ultimoRostoDetectadoMs > 1500) {
          if (estadoAtual.temRosto) {
            estadoAtual.temRosto = false;
            estadoAtual.aviso = MENSAGENS.sem_rosto;
            avisador.reiniciar();
            ultimoResultadoFace = null;
            presenter.reset();
            if (typeof renderizador?.ocultarOculos === 'function') {
              renderizador.ocultarOculos();
            }
            notificarMudanca();
          }
        }
      }

      // Verificação de descarte para diagnóstico: se tinha rosto mas a pose ficou velha (> idadeMaxMs)
      if (estadoAtual.temRosto && !presenter.sample(fimInferencia)) {
        coletorDiag.descartado();
      }
    } catch (erro) {
      if (destruido) return;
      console.error('Erro no processamento do quadro:', erro);
    }
  }

  async function iniciarCamera(): Promise<void> {
    if (destruido) return;

    if (iniciandoCameraPromise) {
      return iniciandoCameraPromise;
    }

    if (estadoAtual.fase === 'camera' && cameraStream?.active) {
      return;
    }

    iniciandoCameraPromise = (async () => {
      estadoAtual.fase = 'carregando';
      estadoAtual.erro = undefined;
      notificarMudanca();

      try {
        // 1. Obtém stream de câmera
        cameraStream = await solicitarCamera();

        // 2. Prepara elemento de vídeo
        if (!videoElement) {
          videoElement = document.createElement('video');
          videoElement.autoplay = true;
          videoElement.playsInline = true;
          videoElement.muted = true;
          videoElement.style.display = 'none';
          videoElement.setAttribute('aria-hidden', 'true');
          if (container && typeof container.appendChild === 'function') {
            container.appendChild(videoElement);
          }
        }
        videoElement.srcObject = cameraStream;
        const playPromise = videoElement.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          await playPromise.catch(() => {});
        }

        // 3. Prepara renderizador e detector
        const rend = await obterRenderizador();
        rend.definirFonte(videoElement);
        segmentadorCabelo?.reiniciar();
        rend.definirCabelo?.(null);
        sincronizarTamanhoContainer();

        await obterDetector();

        // 4. Inicia bombeamento de quadros para detecção
        if (framePump) {
          framePump.stop();
        }
        framePump = new CameraFramePump(
          videoElement,
          async (inicio) => processarQuadroCamera(inicio),
          (erro) => {
            console.error('Erro no frame pump:', erro);
          }
        );
        framePump.start();

        // 5. Inicia o loop contínuo de renderização do vídeo + óculos
        iniciarLoopRender();

        estadoAtual.fase = 'camera';
        notificarMudanca();
      } catch (erro: any) {
        pararCamera();
        const err = erro instanceof ErroProvador ? erro : new ErroProvador('camera_negada');
        estadoAtual.fase = 'erro';
        estadoAtual.erro = err;
        notificarMudanca();
        throw err;
      } finally {
        iniciandoCameraPromise = null;
      }
    })();

    return iniciandoCameraPromise;
  }

  function pararCamera(): void {
    pararLoopRender();

    if (framePump) {
      framePump.stop();
      framePump = null;
    }

    if (cameraStream) {
      if (dependencias?.pararCamera) {
        dependencias.pararCamera(cameraStream);
      } else {
        cameraStream.getTracks().forEach((track) => track.stop());
      }
      cameraStream = null;
    }

    if (videoElement) {
      videoElement.srcObject = null;
      if (videoElement.parentElement) {
        videoElement.parentElement.removeChild(videoElement);
      }
      videoElement = null;
    }

    filtroPose.reset();
    presenter.reset();
    estimadorIris.reiniciar();
    inicioCalibracaoIrisMs = null;
    calibradoIris = false;
    estadoAtual.calibrandoIris = undefined;
    ultimoResultadoFace = null;
    if (typeof renderizador?.ocultarOculos === 'function') {
      renderizador.ocultarOculos(true);
    }
  }

  async function carregarArmacao(armacao: Armacao): Promise<void> {
    if (destruido) return;

    armacaoAtual = armacao;
    estadoAtual.armacaoId = armacao.id;

    const rend = await obterRenderizador();
    try {
      await rend.carregarGlb(armacao.glbUrl, { larguraMm: armacao.larguraMm });
      notificarMudanca();
    } catch (err) {
      throw new ErroProvador('glb_falhou');
    }
  }

  async function usarFoto(arquivo: Blob): Promise<void> {
    if (destruido) return;

    const falhaFoto = (codigo: 'foto_invalida' = 'foto_invalida') => {
      const err = new ErroProvador(codigo);
      estadoAtual.fase = 'erro';
      estadoAtual.erro = err;
      notificarMudanca();
      return err;
    };

    if (!arquivo || !(arquivo instanceof Blob)) {
      throw falhaFoto('foto_invalida');
    }

    const tiposAceitos = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (arquivo.type && !tiposAceitos.includes(arquivo.type.toLowerCase())) {
      throw falhaFoto('foto_invalida');
    }

    if (arquivo.size > 15 * 1024 * 1024) {
      throw falhaFoto('foto_invalida');
    }

    pararCamera();

    estadoAtual.fase = 'carregando';
    notificarMudanca();

    try {
      // Decodifica respeitando a orientacao EXIF e reduz o lado maior para no maximo 1600 px (so em memoria).
      const { carregarImagem } = await import('./deteccao/foto');
      const img = await carregarImagem(arquivo);
      bitmapsCriados.push(img);

      const det = await obterDetector();
      const resultado = await det.detectarImagem(img);

      const rend = await obterRenderizador();
      rend.definirFonte(img);
      segmentadorCabelo?.reiniciar();
      rend.definirCabelo?.(null);

      if (resultado && resultado.pontos && resultado.pontos.length >= 478 * 3) {
        estadoAtual.temRosto = true;
        estadoAtual.aviso = undefined;

        const pose = montarPoseCabeca(resultado);
        if (pose) {
          const irisMm = eyeMidFromIris(resultado.pontos, resultado.larguraFrame, resultado.alturaFrame);
          const eyeMid = estadoAtual.dpMm ?? blendEyeMid(irisMm);
          const poseAjustada = aplicarEscalaPessoal(pose, eyeMid, 1.0);
          rend.aplicarPose(poseAjustada, resultado, tamanhoAtual);
          rend.desenhar();

          // Cabelo na frente: a foto aparece logo e o cabelo entra assim que a mascara chega.
          const seg = obterSegmentadorCabelo();
          if (seg) {
            const fotoAtual = img;
            void segmentarFoto(seg, fotoAtual, resultado.pontos).then((m) => {
              if (destruido || !m || estadoAtual.fase !== 'foto') return;
              rend.definirCabelo?.(m);
              rend.desenhar();
            });
          }
        }
      } else {
        estadoAtual.temRosto = false;
        estadoAtual.aviso = MENSAGENS.sem_rosto;
        rend.limparOculos();
        rend.desenhar();
      }

      estadoAtual.fase = 'foto';
      notificarMudanca();
    } catch (err: any) {
      // Registra apenas a mensagem tecnica do erro (nunca imagem nem pontos do rosto).
      console.error('Provador: falha no modo foto:', err instanceof Error ? err.message : String(err));
      estadoAtual.fase = 'erro';
      const e = err instanceof ErroProvador ? err : new ErroProvador('foto_invalida');
      estadoAtual.erro = e;
      notificarMudanca();
      throw e;
    }
  }

  async function voltarParaCamera(): Promise<void> {
    if (destruido) return;
    await iniciarCamera();
  }

  async function tirarFoto(): Promise<void> {
    if (destruido) return;
    if (estadoAtual.fase !== 'camera' || !videoElement) {
      return;
    }

    // Congela o quadro atual
    const canvasCongelado = document.createElement('canvas');
    canvasCongelado.width = videoElement.videoWidth || 1280;
    canvasCongelado.height = videoElement.videoHeight || 720;
    const ctx = canvasCongelado.getContext('2d');
    if (ctx) {
      ctx.drawImage(videoElement, 0, 0, canvasCongelado.width, canvasCongelado.height);
    }

    pararCamera();

    const rend = await obterRenderizador();
    rend.definirFonte(canvasCongelado);
    rend.desenhar();

    estadoAtual.fase = 'foto';
    notificarMudanca();
  }

  function aumentar(): void {
    tamanhoAtual = aumentarTamanho(tamanhoAtual);
    estadoAtual.tamanhoPercent = tamanhoAtual;
    notificarMudanca();
  }

  function diminuir(): void {
    tamanhoAtual = diminuirTamanho(tamanhoAtual);
    estadoAtual.tamanhoPercent = tamanhoAtual;
    notificarMudanca();
  }

  function restaurarTamanhoPadrao(): void {
    tamanhoAtual = restaurarTamanho();
    estadoAtual.tamanhoPercent = tamanhoAtual;
    notificarMudanca();
  }

  function obterTamanhoPercent(): number {
    return tamanhoAtual;
  }

  async function medirDP(): Promise<{ dpMm: number; confianca: number }> {
    if (destruido) {
      throw new ErroProvador('sem_camera');
    }

    const faseAnterior = estadoAtual.fase;
    estadoAtual.fase = 'medindo_dp';
    estadoAtual.contagemDP = 3;
    notificarMudanca();

    const calibracao = new CalibracaoDP();
    medindoDP = true;
    sessaoCalibracao = calibracao;

    return new Promise<{ dpMm: number; confianca: number }>((resolve, reject) => {
      let segundos = 3;

      const timerId = setInterval(() => {
        if (destruido || !medindoDP) {
          clearInterval(timerId);
          return;
        }

        segundos--;
        if (segundos > 0) {
          estadoAtual.contagemDP = segundos;
          notificarMudanca();
        } else {
          clearInterval(timerId);
          medindoDP = false;
          sessaoCalibracao = null;
          estadoAtual.fase = faseAnterior === 'inativo' ? 'inativo' : 'camera';
          delete estadoAtual.contagemDP;

          const res = typeof (calibracao as any).obterResultado === 'function'
            ? (calibracao as any).obterResultado()
            : typeof (calibracao as any).resultado === 'function'
            ? (calibracao as any).resultado()
            : null;

          if (!res || res.dpMm === null || res.dpMm === undefined) {
            notificarMudanca();
            reject(new ErroProvador('sem_rosto'));
          } else {
            estadoAtual.dpMm = res.dpMm;
            notificarMudanca();
            resolve({ dpMm: res.dpMm, confianca: res.confianca });
          }
        }
      }, 1000);
    });
  }

  async function exportarImagem(): Promise<Blob> {
    if (destruido) {
      throw new ErroProvador('sem_suporte');
    }
    const rend = await obterRenderizador();
    return rend.capturarImagem();
  }

  function obterEstado(): EstadoProvador {
    return { ...estadoAtual };
  }

  function destruir(): void {
    if (destruido) return;
    destruido = true;

    medindoDP = false;
    sessaoCalibracao = null;

    if (resizeObserverContainer) {
      resizeObserverContainer.disconnect();
      resizeObserverContainer = null;
    }

    pararCamera();

    if (segmentadorCabelo) {
      segmentadorCabelo.fechar();
      segmentadorCabelo = null;
    }

    if (detector) {
      try {
        detector.destruir();
      } catch {}
      detector = null;
    }

    if (renderizador) {
      try {
        renderizador.destruir();
      } catch {}
      renderizador = null;
    }

    for (const url of objectUrlsCriadas) {
      try {
        URL.revokeObjectURL(url);
      } catch {}
    }
    objectUrlsCriadas.length = 0;
    for (const bmp of bitmapsCriados) {
      try { bmp.close(); } catch { /* ja liberado */ }
    }
    bitmapsCriados.length = 0;

    if (removerOverlay) {
      removerOverlay();
      removerOverlay = null;
    }

    coletorDiag.reset();
    estadoAtual.fase = 'inativo';
    estadoAtual.temRosto = false;
    notificarMudanca();
  }

  return {
    iniciarCamera,
    pararCamera,
    carregarArmacao,
    usarFoto,
    voltarParaCamera,
    tirarFoto,
    aumentar,
    diminuir,
    restaurarTamanho: restaurarTamanhoPadrao,
    tamanhoPercent: obterTamanhoPercent,
    medirDP,
    exportarImagem,
    estado: obterEstado,
    destruir,
  };
}
