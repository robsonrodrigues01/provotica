'use client';

import React, { useState } from 'react';
import { registrar } from '@/lib/rastreador';

export interface BotaoCompartilharProps {
  titulo?: string;
  texto?: string;
  url: string;
  className?: string;
  produtoId?: string;
}

export function BotaoCompartilhar({
  titulo,
  texto,
  url,
  className,
  produtoId,
}: BotaoCompartilharProps) {
  const [mensagemCopiado, setMensagemCopiado] = useState(false);

  async function handleCompartilhar() {
    registrar('compartilhamento', { produtoId });

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: titulo,
          text: texto,
          url,
        });
        return;
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(url);
        setMensagemCopiado(true);
        setTimeout(() => {
          setMensagemCopiado(false);
        }, 2500);
        return;
      } catch {
        // Fallback silencioso ou para textarea se a Clipboard API falhar
      }
    }

    try {
      if (typeof document !== 'undefined') {
        const textarea = document.createElement('textarea');
        textarea.value = url;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        setMensagemCopiado(true);
        setTimeout(() => {
          setMensagemCopiado(false);
        }, 2500);
      }
    } catch {
      // Fallback final
    }
  }

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', position: 'relative' }}>
      <button
        type="button"
        className={['btn-compartilhar', className].filter(Boolean).join(' ')}
        onClick={handleCompartilhar}
        aria-label="Compartilhar link deste produto"
        title="Compartilhar"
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
          <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
          <polyline points="16 6 12 2 8 6" />
          <line x1="12" y1="2" x2="12" y2="15" />
        </svg>
        <span>Compartilhar</span>
      </button>

      {mensagemCopiado && (
        <span
          role="status"
          aria-live="polite"
          style={{
            position: 'absolute',
            bottom: '100%',
            left: '50%',
            transform: 'translateX(-50%)',
            marginBottom: '6px',
            backgroundColor: '#11131B',
            color: '#FAFAF6',
            padding: '4px 10px',
            borderRadius: '6px',
            fontSize: '0.8125rem',
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
            zIndex: 10,
          }}
        >
          Link copiado
        </span>
      )}
    </div>
  );
}
