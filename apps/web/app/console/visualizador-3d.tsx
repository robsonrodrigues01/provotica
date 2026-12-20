'use client';

import type {} from './model-viewer';
import React, { useEffect, useRef, useState } from 'react';

interface Visualizador3DProps {
  src: string;
  alt: string;
  className?: string;
}

export function Visualizador3D({ src, alt, className }: Visualizador3DProps) {
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(false);
  const modelViewerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    // Import dinamico do web component apenas no navegador
    import('@google/model-viewer').catch((err) => {
      console.error('Falha ao importar @google/model-viewer:', err);
      setErro(true);
      setCarregando(false);
    });
  }, []);

  useEffect(() => {
    const el = modelViewerRef.current;
    if (!el) return;

    // Se ja disparou load antes da associacao do listener
    if ((el as any).loaded) {
      setCarregando(false);
      setErro(false);
      el.setAttribute('data-loaded', 'true');
      return;
    }

    const onLoad = () => {
      setCarregando(false);
      setErro(false);
      el.setAttribute('data-loaded', 'true');
    };

    const handleError = (e: Event) => {
      console.warn('Erro ao carregar modelo 3D:', e);
      setCarregando(false);
      setErro(true);
      el.setAttribute('data-error', 'true');
    };

    el.addEventListener('load', onLoad);
    el.addEventListener('error', handleError);

    return () => {
      el.removeEventListener('load', onLoad);
      el.removeEventListener('error', handleError);
    };
  }, [src]);

  return (
    <div
      className={['prod-visualizador', className].filter(Boolean).join(' ')}
      style={{
        position: 'relative',
        width: '100%',
        touchAction: 'pan-y',
      }}
    >
      <style>{`
        @keyframes prod-spin {
          to { transform: rotate(360deg); }
        }
      `}</style>

      {/* Indicador de carregamento acessivel */}
      {carregando && !erro && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '12px',
            backgroundColor: 'var(--surface-subtle, #F0F2F7)',
            zIndex: 2,
            color: 'var(--muted, #595F70)',
            fontSize: '0.9375rem',
            fontWeight: 600,
          }}
        >
          <div
            style={{
              width: '32px',
              height: '32px',
              border: '3px solid var(--border, #D8DCE6)',
              borderTopColor: 'var(--loja-cor, var(--action, #002BFD))',
              borderRadius: '50%',
              animation: 'prod-spin 0.8s linear infinite',
            }}
          />
          <span>Carregando modelo 3D</span>
        </div>
      )}

      {/* Mensagem de erro amigavel se o GLB falhar */}
      {erro && (
        <div
          role="alert"
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            textAlign: 'center',
            backgroundColor: 'var(--surface-subtle, #F0F2F7)',
            color: 'var(--muted, #595F70)',
            zIndex: 2,
            gap: '8px',
          }}
        >
          <span style={{ fontWeight: 600, color: 'var(--text, #11131B)' }}>
            Nao foi possivel carregar o modelo 3D
          </span>
          <span style={{ fontSize: '0.875rem' }}>
            Voce pode conferir as fotos deste modelo na galeria abaixo.
          </span>
        </div>
      )}

      {/* Dica de interacao */}
      {!carregando && !erro && (
        <div
          style={{
            position: 'absolute',
            bottom: '12px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 2,
            pointerEvents: 'none',
            backgroundColor: 'rgba(17, 19, 27, 0.75)',
            color: '#FAFAF6',
            padding: '4px 12px',
            borderRadius: '999px',
            fontSize: '0.8125rem',
            fontWeight: 500,
            whiteSpace: 'nowrap',
          }}
        >
          Arraste para girar, role para ampliar
        </div>
      )}

      {/* Elemento model-viewer */}
      <model-viewer
        ref={modelViewerRef}
        src={src}
        alt={alt}
        camera-controls=""
        touch-action="pan-y"
        auto-rotate=""
        shadow-intensity="1"
        interaction-prompt="auto"
        className="prod-visualizador"
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          border: 'none',
          backgroundColor: 'transparent',
          outline: 'none',
          touchAction: 'pan-y',
        }}
      />
    </div>
  );
}
