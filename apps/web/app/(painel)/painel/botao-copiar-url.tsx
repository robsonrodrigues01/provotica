'use client';

import React, { useState } from 'react';
import { urlCatalogo } from '@provotica/shared';

interface BotaoCopiarUrlProps {
  slug: string;
  url?: string;
}

export function BotaoCopiarUrl({ slug, url = urlCatalogo(slug) }: BotaoCopiarUrlProps) {
  const [copiado, setCopiado] = useState(false);
  const [mostrarFallback, setMostrarFallback] = useState(false);

  const handleCopiar = async () => {
    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        throw new Error('Clipboard indisponível');
      }
      await navigator.clipboard.writeText(url);
      setCopiado(true);
      setMostrarFallback(false);
      setTimeout(() => {
        setCopiado(false);
      }, 3000);
    } catch {
      setMostrarFallback(true);
    }
  };

  return (
    <div style={{ position: 'relative', display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-start' }}>
      <button
        type="button"
        onClick={handleCopiar}
        className="btn btn-secondary"
        style={{
          minHeight: 38,
          padding: '6px 14px',
          fontSize: '0.875rem',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          whiteSpace: 'nowrap',
          cursor: 'pointer',
        }}
        title={url}
      >
        {copiado ? 'URL copiada!' : 'Copiar URL do catálogo'}
      </button>

      {mostrarFallback && (
        <div
          role="region"
          aria-label="Cópia manual de endereço"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            zIndex: 50,
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-control)',
            padding: '8px 10px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            minWidth: 260,
          }}
        >
          <input
            type="text"
            readOnly
            value={url}
            autoFocus
            onClick={(e) => e.currentTarget.select()}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="Endereço do catálogo para cópia"
            style={{
              height: 32,
              minHeight: 32,
              padding: '0 8px',
              fontSize: '0.8125rem',
              flex: 1,
            }}
          />
          <button
            type="button"
            onClick={() => {
              try {
                navigator.clipboard.writeText(url).then(() => {
                  setCopiado(true);
                  setMostrarFallback(false);
                  setTimeout(() => setCopiado(false), 3000);
                });
              } catch {
                // Seleção do input manual atende
              }
            }}
            className="btn btn-primary"
            style={{ minHeight: 32, height: 32, padding: '0 10px', fontSize: '0.75rem' }}
          >
            Copiar
          </button>
        </div>
      )}
    </div>
  );
}
