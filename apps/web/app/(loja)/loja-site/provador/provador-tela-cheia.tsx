'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import './provador.css';
import { registrar } from '@/lib/rastreador';

export type FaseProvador =
  | 'inativo'
  | 'carregando'
  | 'camera'
  | 'foto'
  | 'erro'
  | 'medindo_dp';

export interface ErroProvadorInfo {
  codigo?: string;
  mensagem?: string;
}

export interface EstadoProvador {
  fase: FaseProvador;
  erro?: ErroProvadorInfo | any;
  tamanhoPercent: number;
  armacaoId?: string;
  temRosto: boolean;
  calibrandoIris?: boolean;
  contagemDP?: number;
  dpMm?: number;
  diag?: any;
  aviso?: string;
}

export interface Provador {
  iniciarCamera(): Promise<void>;
  pararCamera(): void;
  carregarArmacao(armacao: {
    id: string;
    nome: string;
    glbUrl: string;
    marca?: string;
    fotoUrl?: string;
    larguraMm?: number;
  }): Promise<void>;
  usarFoto(arquivo: Blob): Promise<void>;
  voltarParaCamera(): Promise<void>;
  tirarFoto(): Promise<void>;
  aumentar(): void;
  diminuir(): void;
  restaurarTamanho(): void;
  tamanhoPercent(): number;
  medirDP(): Promise<{ dpMm: number; confianca: number }>;
  exportarImagem(): Promise<Blob>;
  estado(): EstadoProvador;
  destruir(): void;
}

export interface ArmacaoItem {
  id: string;
  marca?: string;
  nome: string;
  glbUrl: string;
  fotoUrl?: string;
  /** Largura total da frente em mm, da medida do cadastro */
  larguraMm?: number;
}

export interface ProvadorTelaCheiaProps {
  armacoes: ArmacaoItem[];
  armacaoInicialId: string;
  aoFechar: () => void;
}

const AVISO_SIMULACAO_PADRAO =
  'Simulação visual. O ajuste final e a lente com grau são feitos na loja.';

export function ProvadorTelaCheia({
  armacoes,
  armacaoInicialId,
  aoFechar,
}: ProvadorTelaCheiaProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const palcoRef = useRef<HTMLDivElement>(null);
  const provadorRef = useRef<Provador | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [carregando, setCarregando] = useState(true);
  const [armacaoAtivaId, setArmacaoAtivaId] = useState(armacaoInicialId);
  const [estado, setEstado] = useState<EstadoProvador>({
    fase: 'carregando',
    tamanhoPercent: 100,
    temRosto: false,
  });
  const [mensagemDP, setMensagemDP] = useState<string | null>(null);
  const [exportando, setExportando] = useState(false);

  const armacaoAtiva =
    armacoes.find((a) => a.id === armacaoAtivaId) || armacoes[0];

  // Travar o scroll do fundo ao abrir e restaurar ao fechar
  useEffect(() => {
    const scrollOriginal = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = scrollOriginal;
    };
  }, []);

  // Gerenciamento de foco acessivel e tecla Escape
  useEffect(() => {
    const anteriorFoco = document.activeElement as HTMLElement | null;

    if (dialogRef.current) {
      dialogRef.current.focus();
    }

    function tratarKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        aoFechar();
        return;
      }

      if (e.key === 'Tab' && dialogRef.current) {
        const focaveis = dialogRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focaveis.length === 0) return;

        const primeiro = focaveis[0];
        const ultimo = focaveis[focaveis.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === primeiro) {
            e.preventDefault();
            ultimo.focus();
          }
        } else {
          if (document.activeElement === ultimo) {
            e.preventDefault();
            primeiro.focus();
          }
        }
      }
    }

    window.addEventListener('keydown', tratarKeyDown);

    return () => {
      window.removeEventListener('keydown', tratarKeyDown);
      anteriorFoco?.focus?.();
    };
  }, [aoFechar]);

  // Carregamento dinamico de @provotica/tryon e inicializacao do provador
  useEffect(() => {
    let cancelado = false;

    async function inicializar() {
      try {
        setCarregando(true);
        const tryon = await import('@provotica/tryon');
        if (cancelado || !palcoRef.current) return;

        const urlParams =
          typeof window !== 'undefined'
            ? new URLSearchParams(window.location.search)
            : new URLSearchParams();
        const diagAtivo = urlParams.get('diag') === '1' || urlParams.has('diag');
        const idadeMaxParam =
          diagAtivo && urlParams.get('idadeMaxPose')
            ? Number(urlParams.get('idadeMaxPose'))
            : undefined;

        const inst = tryon.criarProvador({
          container: palcoRef.current,
          urls: {
            modelo: '/tryon/face_landmarker.task',
            wasm: '/tryon/wasm',
          },
          diagnostico: diagAtivo,
          idadeMaxPoseMs:
            idadeMaxParam && Number.isFinite(idadeMaxParam) && idadeMaxParam > 0
              ? idadeMaxParam
              : undefined,
          aoMudar: (novoEstado: EstadoProvador) => {
            if (cancelado) return;
            setEstado(novoEstado);
            if (diagAtivo || process.env.NODE_ENV === 'test') {
              (window as any).__provadorEstado = novoEstado;
            }
          },
          dependencias: {
            criarDetector: (opts) => tryon.criarDetector(opts),
            criarRenderizador: (container, opts) =>
              new tryon.RenderizadorOculos(container, opts),
            abrirCamera: (opts) =>
              tryon.abrirCamera({
                facingMode: opts?.facingMode === 'environment' ? 'environment' : 'user',
                larguraIdeal: opts?.largura,
              }),
            pararCamera: (stream) => tryon.pararCamera(stream),
          },
        });

        provadorRef.current = inst;

        // Carrega armacao inicial
        const inicial =
          armacoes.find((a) => a.id === armacaoInicialId) || armacoes[0];
        if (inicial) {
          await inst.carregarArmacao({
            id: inicial.id,
            nome: inicial.nome,
            glbUrl: inicial.glbUrl,
            marca: inicial.marca,
            fotoUrl: inicial.fotoUrl,
            larguraMm: inicial.larguraMm,
          });
        }

        // Inicia stream de camera
        await inst.iniciarCamera();
        if (cancelado) return;
        setCarregando(false);
        registrar('prova_camera', { produtoId: armacaoInicialId });
      } catch (err: any) {
        if (cancelado) return;
        setCarregando(false);
        setEstado((prev: EstadoProvador) => ({
          ...prev,
          fase: 'erro',
          erro: err,
        }));
      }
    }

    inicializar();

    return () => {
      cancelado = true;
      if (provadorRef.current) {
        provadorRef.current.destruir();
        provadorRef.current = null;
      }
      if (typeof window !== 'undefined') {
        delete (window as any).__provadorEstado;
      }
    };
  }, [armacaoInicialId, armacoes]);

  // Acoes de controle de tamanho
  const handleTamanhoMenos = useCallback(() => {
    provadorRef.current?.diminuir();
  }, []);

  const handleTamanhoMais = useCallback(() => {
    provadorRef.current?.aumentar();
  }, []);

  const handleTamanhoRestaurar = useCallback(() => {
    provadorRef.current?.restaurarTamanho();
  }, []);

  // Troca de armacao
  const handleTrocarArmacao = useCallback(async (item: ArmacaoItem) => {
    setArmacaoAtivaId(item.id);
    if (provadorRef.current) {
      await provadorRef.current.carregarArmacao({
        id: item.id,
        nome: item.nome,
        glbUrl: item.glbUrl,
        marca: item.marca,
        fotoUrl: item.fotoUrl,
        larguraMm: item.larguraMm,
      });
    }
  }, []);

  // Medicao de DP
  const handleMedirDP = useCallback(async () => {
    setMensagemDP(null);
    if (!provadorRef.current) return;
    try {
      const res = await provadorRef.current.medirDP();
      if (res && res.dpMm) {
        const mm = Math.round(res.dpMm);
        setMensagemDP(`DP estimada: ${mm} mm. É uma estimativa visual.`);
      }
    } catch {
      setMensagemDP('Não foi possível estimar a DP. Centralize o rosto e tente novamente.');
    }
  }, []);

  // Captura / Foto
  const handleTirarFoto = useCallback(async () => {
    if (!provadorRef.current) return;
    try {
      await provadorRef.current.tirarFoto();
      registrar('prova_foto', { produtoId: armacaoAtivaId });
    } catch (err) {
      console.error('Falha ao tirar foto:', err);
    }
  }, [armacaoAtivaId]);

  const handleUsarFoto = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file && provadorRef.current) {
        try {
          await provadorRef.current.usarFoto(file);
          registrar('prova_foto', { produtoId: armacaoAtivaId });
        } catch (err: any) {
          setEstado((prev: EstadoProvador) => ({
            ...prev,
            fase: 'erro',
            erro: err,
          }));
        }
        e.target.value = '';
      }
    },
    [armacaoAtivaId]
  );

  // Baixar imagem do canvas composto
  const handleBaixar = useCallback(async () => {
    if (!provadorRef.current || exportando) return;
    setExportando(true);
    try {
      const blob = await provadorRef.current.exportarImagem();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `provotica-${armacaoAtiva?.nome || 'armacao'}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.error('Falha ao exportar imagem:', err);
    } finally {
      setExportando(false);
    }
  }, [armacaoAtiva, exportando]);

  // Compartilhar imagem
  const handleCompartilhar = useCallback(async () => {
    if (!provadorRef.current || exportando) return;
    setExportando(true);
    try {
      const blob = await provadorRef.current.exportarImagem();
      const nomeArquivo = `provotica-${armacaoAtiva?.nome || 'armacao'}.png`;
      const file = new File([blob], nomeArquivo, { type: 'image/png' });

      if (
        typeof navigator !== 'undefined' &&
        navigator.canShare &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: 'Provador Virtual - Provótica',
          text: `Experimentei a armação ${armacaoAtiva?.nome || ''}!`,
          files: [file],
        });
      } else {
        // Fallback para download direto
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = nomeArquivo;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        await handleBaixar();
      }
    } finally {
      setExportando(false);
    }
  }, [armacaoAtiva, exportando, handleBaixar]);

  // Voltar para camera ao vivo
  const handleVoltarCamera = useCallback(async () => {
    if (!provadorRef.current) return;
    try {
      await provadorRef.current.voltarParaCamera();
      registrar('prova_camera', { produtoId: armacaoAtivaId });
    } catch (err) {
      console.error('Falha ao voltar para camera:', err);
    }
  }, [armacaoAtivaId]);

  // Tentar novamente em caso de erro
  const handleTentarNovamente = useCallback(async () => {
    if (!provadorRef.current) return;
    try {
      setCarregando(true);
      await provadorRef.current.iniciarCamera();
      setCarregando(false);
      registrar('prova_camera', { produtoId: armacaoAtivaId });
    } catch (err: any) {
      setCarregando(false);
      setEstado((prev: EstadoProvador) => ({
        ...prev,
        fase: 'erro',
        erro: err,
      }));
    }
  }, [armacaoAtivaId]);

  // Atalho para provar com foto quando a camera falha
  const handleProvarComFotoAtalho = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const ehErroCamera = Boolean(
    estado.erro &&
      [
        'camera_negada',
        'sem_camera',
        'sem_suporte',
        'camera_ocupada',
        'contexto_inseguro',
      ].includes(estado.erro.codigo || '')
  );

  const mensagemErro =
    estado.erro?.mensagem ||
    'Não foi possível inicializar o provador. Tente novamente.';

  const emModoFoto = estado.fase === 'foto';
  const tamanhoPercentual = estado.tamanhoPercent ?? 100;

  return (
    <div
      ref={dialogRef}
      className="prv-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Provador virtual"
      tabIndex={-1}
    >
      {/* Container de renderizacao Three / Video */}
      <div ref={palcoRef} className="prv-palco" aria-hidden="true" />

      {/* Camada interativa e controles em vidro */}
      <div className="prv-ui-layer">
        {/* Topo: Botao de fechar e controles de escala / DP */}
        <div className="prv-topo prv-interativo">
          <button
            type="button"
            className="prv-btn-fechar"
            onClick={aoFechar}
            aria-label="Fechar provador virtual"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>

          <div className="prv-controles-topo">
            {/* Controles de tamanho da armacao */}
            <div className="prv-vidro-card prv-interativo">
              <button
                type="button"
                className="prv-btn-ajuste"
                onClick={handleTamanhoMenos}
                aria-label="Diminuir tamanho da armação"
              >
                −
              </button>
              <span className="prv-tamanho-label">
                Tamanho {tamanhoPercentual}%
              </span>
              <button
                type="button"
                className="prv-btn-ajuste"
                onClick={handleTamanhoMais}
                aria-label="Aumentar tamanho da armação"
              >
                +
              </button>
              <button
                type="button"
                className="prv-btn-texto"
                onClick={handleTamanhoRestaurar}
                aria-label="Restaurar tamanho inicial"
              >
                Restaurar
              </button>
            </div>

            {/* Botao de medicao de DP (distancia interpupilar) */}
            {!emModoFoto && (
              <div className="prv-interativo">
                <button
                  type="button"
                  className="prv-btn-texto prv-vidro-card"
                  onClick={handleMedirDP}
                  disabled={estado.contagemDP !== undefined}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    style={{ marginRight: 6 }}
                  >
                    <circle cx="12" cy="12" r="3" />
                    <path d="M3 7V5a2 2 0 0 1 2-2h2" />
                    <path d="M17 3h2a2 2 0 0 1 2 2v2" />
                    <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
                    <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
                  </svg>
                  Medir DP
                </button>
              </div>
            )}

            {/* Orientacao de luz, distancia, calibracao pela iris e rosto nao encontrado */}
            {estado.fase === 'camera' && (estado.calibrandoIris ? 'Ajustando tamanho ao seu rosto...' : estado.aviso) && (
              <div className="prv-dp-status" role="status" aria-live="polite">
                {estado.calibrandoIris ? 'Ajustando tamanho ao seu rosto...' : estado.aviso}
              </div>
            )}

            {/* Resultado da DP */}
            {mensagemDP && (
              <div className="prv-dp-status" role="status">
                {mensagemDP}
              </div>
            )}
          </div>
        </div>

        {/* Overlay de contagem regressiva para DP */}
        {estado.contagemDP !== undefined && (
          <div className="prv-contagem-overlay" role="status" aria-live="polite">
            <div className="prv-contagem-numero">{estado.contagemDP}</div>
            <div className="prv-contagem-texto">Olhe fixamente para a câmera</div>
          </div>
        )}

        {/* Rodape: Faixa de armacoes, acoes principais e aviso */}
        <div className="prv-rodape prv-interativo">
          {/* Faixa de troca de armacoes */}
          {armacoes.length > 1 && (
            <div
              className="prv-carrossel"
              role="region"
              aria-label="Trocar modelo de óculos"
            >
              {armacoes.map((item) => {
                const ativo = item.id === armacaoAtivaId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="prv-item-armacao"
                    onClick={() => handleTrocarArmacao(item)}
                    aria-current={ativo ? 'true' : undefined}
                    aria-label={`Armação ${item.nome}`}
                    title={item.nome}
                  >
                    {item.fotoUrl ? (
                      <img src={item.fotoUrl} alt={item.nome} />
                    ) : (
                      <span className="prv-item-placeholder">
                        {item.nome.slice(0, 8)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Botoes principais: modo camera vs modo foto */}
          <div className="prv-acoes-principais">
            {!emModoFoto ? (
              <>
                <button
                  type="button"
                  className="prv-btn-acao prv-btn-destaque"
                  onClick={handleTirarFoto}
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                    <circle cx="12" cy="13" r="4" />
                  </svg>
                  <span>Tirar foto</span>
                </button>

                <button
                  type="button"
                  className="prv-btn-acao"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="17 8 12 3 7 8" />
                    <line x1="12" y1="3" x2="12" y2="15" />
                  </svg>
                  <span>Enviar foto</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="prv-btn-acao prv-btn-destaque"
                  onClick={handleBaixar}
                  disabled={exportando}
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  <span>{exportando ? 'Preparando...' : 'Baixar'}</span>
                </button>

                <button
                  type="button"
                  className="prv-btn-acao"
                  onClick={handleCompartilhar}
                  disabled={exportando}
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="18" cy="5" r="3" />
                    <circle cx="6" cy="12" r="3" />
                    <circle cx="18" cy="19" r="3" />
                    <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                    <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                  </svg>
                  <span>Compartilhar</span>
                </button>

                <button
                  type="button"
                  className="prv-btn-acao"
                  onClick={handleVoltarCamera}
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M23 7l-7 5 7 5V7z" />
                    <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                  </svg>
                  <span>Voltar para câmera</span>
                </button>
              </>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="prv-input-arquivo"
              onChange={handleUsarFoto}
              aria-label="Selecione uma imagem para provar"
            />
          </div>

          {/* Aviso fixo e obrigatorio */}
          <p className="prv-aviso-simulacao">{AVISO_SIMULACAO_PADRAO}</p>
        </div>
      </div>

      {/* Tela de carregamento */}
      {carregando && (
        <div className="prv-mensagem-overlay" role="status" aria-live="polite">
          <div className="prv-spinner" />
          <div className="prv-carregando-texto">Preparando o provador...</div>
        </div>
      )}

      {/* Tela de erro amigavel */}
      {estado.fase === 'erro' && (
        <div className="prv-mensagem-overlay prv-interativo" role="alert">
          <div className="prv-erro-card">
            <div className="prv-erro-icone">
              <svg
                width="28"
                height="28"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
            </div>
            <p className="prv-erro-msg">{mensagemErro}</p>
            <div className="prv-erro-botoes">
              <button
                type="button"
                className="prv-btn-acao prv-btn-destaque prv-btn-tentar-novamente"
                onClick={handleTentarNovamente}
              >
                Tentar novamente
              </button>
              {ehErroCamera && (
                <button
                  type="button"
                  className="prv-btn-acao prv-btn-provar-foto"
                  onClick={handleProvarComFotoAtalho}
                >
                  Provar com uma foto
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
