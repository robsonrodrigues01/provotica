'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { ProgressoModoEmVoce } from '@/lib/modo-em-voce';

export interface BannerEntradaModoEmVoceProps {
  onAbrirModal: (modoInicial: 'camera' | 'galeria') => void;
}

export function BannerEntradaModoEmVoce({
  onAbrirModal,
}: BannerEntradaModoEmVoceProps) {
  return (
    <section
      className="emvoce-banner emvoce-banner-entrada"
      data-testid="emvoce-banner-entrada"
      aria-label="Modo Em Você"
    >
      <div className="emvoce-banner-texto">
        <strong className="emvoce-banner-titulo">
          Aplique sua foto em todos os modelos
        </strong>
        <span className="emvoce-banner-sub">
          Veja como cada armação fica em você neste catálogo.
        </span>
      </div>
      <div className="emvoce-banner-acoes">
        <button
          type="button"
          className="emvoce-btn emvoce-btn-claro"
          data-testid="emvoce-btn-tirar"
          onClick={() => onAbrirModal('camera')}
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
          >
            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
            <circle cx="12" cy="13" r="4" />
          </svg>
          <span>Tirar foto</span>
        </button>
        <button
          type="button"
          className="emvoce-btn emvoce-btn-contorno-claro"
          data-testid="emvoce-btn-enviar"
          onClick={() => onAbrirModal('galeria')}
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
          >
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <circle cx="9" cy="10" r="2" />
            <path d="M21 16l-5-5-9 9" />
          </svg>
          <span>Enviar foto</span>
        </button>
      </div>
    </section>
  );
}

export interface BannerAtivoModoEmVoceProps {
  fotoPreviewUrl: string;
  aplicadas: number;
  totalCatalogo: number;
  onTrocarFoto: () => void;
  onRemoverFoto: () => void;
}

export function BannerAtivoModoEmVoce({
  fotoPreviewUrl,
  aplicadas,
  totalCatalogo,
  onTrocarFoto,
  onRemoverFoto,
}: BannerAtivoModoEmVoceProps) {
  return (
    <section
      className="emvoce-banner emvoce-banner-ativo"
      data-testid="emvoce-banner-ativo"
      aria-label="Modo Em Você ativo"
    >
      <div className="emvoce-ativo-info">
        <img
          src={fotoPreviewUrl}
          alt="Sua foto aplicada no catálogo"
          className="emvoce-avatar"
          width={52}
          height={52}
        />
        <div className="emvoce-banner-texto">
          <strong className="emvoce-banner-titulo emvoce-banner-titulo-escuro">
            Você está vendo o catálogo no seu rosto
          </strong>
          <span className="emvoce-banner-sub emvoce-banner-sub-escuro">
            {aplicadas} de {totalCatalogo} armações aplicadas. A foto fica só no seu aparelho.
          </span>
        </div>
      </div>
      <div className="emvoce-banner-acoes">
        <button
          type="button"
          className="emvoce-btn emvoce-btn-secundario"
          data-testid="emvoce-btn-trocar"
          onClick={onTrocarFoto}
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
          >
            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
            <circle cx="12" cy="13" r="4" />
          </svg>
          <span>Trocar foto</span>
        </button>
        <button
          type="button"
          className="emvoce-btn emvoce-btn-fantasma"
          data-testid="emvoce-btn-remover"
          onClick={onRemoverFoto}
        >
          Remover minha foto
        </button>
      </div>
    </section>
  );
}

export interface ModalCapturaModoEmVoceProps {
  erro?: string | null;
  onSelecionarFoto: (arquivo: Blob) => void;
  onFechar: () => void;
}

export function ModalCapturaModoEmVoce({
  erro,
  onSelecionarFoto,
  onFechar,
}: ModalCapturaModoEmVoceProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraAberta, setCameraAberta] = useState(false);
  const [erroCamera, setErroCamera] = useState<string | null>(null);

  function encerrarCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraAberta(false);
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        encerrarCamera();
        onFechar();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      encerrarCamera();
    };
  }, [onFechar]);

  async function iniciarCameraLocal() {
    setErroCamera(null);
    try {
      const tryon = await import('@provotica/tryon');
      const stream = await tryon.abrirCamera({
        facingMode: 'user',
        larguraIdeal: 960,
      });
      streamRef.current = stream;
      setCameraAberta(true);
      requestAnimationFrame(() => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current;
          void videoRef.current.play().catch(() => {});
        }
      });
    } catch (err: any) {
      encerrarCamera();
      setErroCamera(
        err?.mensagem ||
          'Não foi possível abrir a câmera. Você pode enviar uma foto da galeria.'
      );
    }
  }

  function capturarDaCamera() {
    const video = videoRef.current;
    if (!video) return;
    const w = video.videoWidth || 640;
    const h = video.videoHeight || 480;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    encerrarCamera();
    canvas.toBlob(
      (blob) => {
        if (blob) {
          onSelecionarFoto(blob);
        } else {
          setErroCamera('Não conseguimos capturar a foto. Tente enviar da galeria.');
        }
      },
      'image/jpeg',
      0.92
    );
  }

  function handleArquivo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      encerrarCamera();
      onSelecionarFoto(file);
      e.target.value = '';
    }
  }

  const mensagemErro = erroCamera || erro;

  return (
    <div
      className="emvoce-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          encerrarCamera();
          onFechar();
        }
      }}
    >
      <div
        className="emvoce-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Aplique sua foto em todos os modelos"
        data-testid="emvoce-modal-captura"
      >
        <span className="emvoce-sheet-handle" aria-hidden="true" />

        <div className="emvoce-sheet-topo">
          <div>
            <h2 className="emvoce-sheet-titulo">
              Aplique sua foto em todos os modelos
            </h2>
            <p className="emvoce-sheet-desc">
              Com uma foto sua, você vê como cada armação fica em você neste catálogo.
            </p>
          </div>
          <button
            type="button"
            className="emvoce-btn-fechar"
            onClick={() => {
              encerrarCamera();
              onFechar();
            }}
            aria-label="Fechar"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {!cameraAberta ? (
          <>
            <div className="emvoce-dicas" aria-label="Orientações para a foto">
              <div className="emvoce-dica">
                <span className="emvoce-dica-icone" aria-hidden="true">
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="9" r="4" />
                    <path d="M5 21c0-4 3-6 7-6s7 2 7 6" />
                  </svg>
                </span>
                <span>Rosto de frente</span>
              </div>
              <div className="emvoce-dica">
                <span className="emvoce-dica-icone" aria-hidden="true">
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="4" />
                    <path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" />
                  </svg>
                </span>
                <span>Boa luz</span>
              </div>
              <div className="emvoce-dica">
                <span className="emvoce-dica-icone" aria-hidden="true">
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="6.5" cy="14" r="3.5" />
                    <circle cx="17.5" cy="14" r="3.5" />
                    <path d="M10 14h4M3 14l2-7M21 14l-2-7M4 20L20 8" />
                  </svg>
                </span>
                <span>Sem óculos</span>
              </div>
            </div>

            {mensagemErro && (
              <div className="emvoce-erro" role="alert">
                {mensagemErro}
              </div>
            )}

            <div className="emvoce-sheet-acoes">
              <button
                type="button"
                className="emvoce-btn emvoce-btn-primario emvoce-btn-bloco"
                data-testid="emvoce-modal-tirar"
                onClick={iniciarCameraLocal}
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
                <span>Tirar foto agora</span>
              </button>

              <button
                type="button"
                className="emvoce-btn emvoce-btn-secundario emvoce-btn-bloco"
                data-testid="emvoce-modal-enviar"
                onClick={() => inputRef.current?.click()}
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
                  <rect x="3" y="4" width="18" height="16" rx="2" />
                  <circle cx="9" cy="10" r="2" />
                  <path d="M21 16l-5-5-9 9" />
                </svg>
                <span>Enviar da galeria</span>
              </button>
            </div>
          </>
        ) : (
          <div className="emvoce-camera-box">
            <video
              ref={videoRef}
              className="emvoce-camera-video"
              autoPlay
              playsInline
              muted
            />
            <div className="emvoce-sheet-acoes">
              <button
                type="button"
                className="emvoce-btn emvoce-btn-primario emvoce-btn-bloco"
                data-testid="emvoce-camera-capturar"
                onClick={capturarDaCamera}
              >
                Capturar foto
              </button>
              <button
                type="button"
                className="emvoce-btn emvoce-btn-secundario emvoce-btn-bloco"
                onClick={encerrarCamera}
              >
                Voltar
              </button>
            </div>
          </div>
        )}

        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="emvoce-input-oculto"
          data-testid="emvoce-input-foto"
          onChange={handleArquivo}
          aria-label="Selecionar foto do rosto da galeria"
        />

        <div className="emvoce-privacidade">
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
          >
            <rect x="4" y="10" width="16" height="11" rx="2" />
            <path d="M8 10V7a4 4 0 0 1 8 0v3" />
          </svg>
          <span>
            A foto é analisada no seu aparelho e não é enviada nem guardada pela loja.
          </span>
        </div>
      </div>
    </div>
  );
}

export interface ModalProcessandoModoEmVoceProps {
  fotoPreviewUrl: string | null;
  progresso: ProgressoModoEmVoce;
  onCancelar: () => void;
}

export function ModalProcessandoModoEmVoce({
  fotoPreviewUrl,
  progresso,
  onCancelar,
}: ModalProcessandoModoEmVoceProps) {
  return (
    <div className="emvoce-backdrop" role="presentation">
      <div
        className="emvoce-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Aplicando as armações"
        data-testid="emvoce-modal-processando"
      >
        <span className="emvoce-sheet-handle" aria-hidden="true" />

        <div className="emvoce-sheet-topo">
          <div>
            <h2 className="emvoce-sheet-titulo">Aplicando as armações</h2>
            <p className="emvoce-sheet-desc">
              Isso roda no seu aparelho e leva poucos segundos.
            </p>
          </div>
        </div>

        {fotoPreviewUrl && (
          <div className="emvoce-progresso-previa">
            <img
              src={fotoPreviewUrl}
              alt="Sua foto sendo preparada localmente"
              className="emvoce-progresso-img"
            />
            <span className="emvoce-scan-linha" aria-hidden="true" />
          </div>
        )}

        <div className="emvoce-progresso-bloco" role="status" aria-live="polite">
          <div className="emvoce-progresso-linha">
            <strong>
              {progresso.processadas} de {progresso.total} armações
            </strong>
            <span>{progresso.percentual}%</span>
          </div>
          <div
            className="emvoce-barra"
            role="progressbar"
            aria-valuenow={progresso.percentual}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Progresso de aplicação das armações"
          >
            <div
              className="emvoce-barra-preenchimento"
              style={{ width: `${progresso.percentual}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          className="emvoce-btn emvoce-btn-secundario emvoce-btn-bloco"
          data-testid="emvoce-btn-cancelar"
          onClick={onCancelar}
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
