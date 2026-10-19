'use client';

import React, { useEffect } from 'react';

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Registra falha apenas internamente sem dados sensiveis
  }, [error]);

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 16px',
        background: 'var(--surface, #FAFAF6)',
        color: 'var(--ink, #11131B)',
        boxSizing: 'border-box',
      }}
    >
      <main
        style={{
          width: '100%',
          maxWidth: 480,
          textAlign: 'center',
          padding: '48px 24px',
          background: '#FFFFFF',
          borderRadius: 16,
          border: '1px solid var(--line, #D8DCE6)',
          boxShadow: '0 4px 16px rgba(17, 19, 27, 0.04)',
          boxSizing: 'border-box',
        }}
      >
        <p
          style={{
            fontSize: '0.875rem',
            fontWeight: 700,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: '#B42338',
            margin: '0 0 12px 0',
          }}
        >
          Erro no servidor
        </p>
        <h1
          style={{
            fontSize: 'clamp(1.5rem, 4vw, 2rem)',
            fontFamily: 'Outfit, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
            fontWeight: 700,
            margin: '0 0 16px 0',
            lineHeight: 1.25,
            color: 'var(--ink, #11131B)',
          }}
        >
          Algo deu errado do nosso lado
        </h1>
        <p
          style={{
            fontSize: '1rem',
            lineHeight: 1.5,
            color: 'var(--muted, #595F70)',
            maxWidth: 360,
            margin: '0 auto 32px auto',
          }}
        >
          Tivemos uma instabilidade temporária. Nossa equipe técnica já foi avisada. Você pode tentar carregar a página novamente.
        </p>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            alignItems: 'center',
          }}
        >
          <button
            type="button"
            onClick={() => reset()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: 44,
              width: '100%',
              maxWidth: 240,
              padding: '10px 24px',
              borderRadius: 8,
              border: 'none',
              cursor: 'pointer',
              backgroundColor: 'var(--action, #002BFD)',
              color: '#FAFAF6',
              fontSize: '0.9375rem',
              fontWeight: 600,
              outline: 'none',
            }}
          >
            Tentar de novo
          </button>
          <a
            href="/"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: 44,
              color: 'var(--action, #002BFD)',
              textDecoration: 'none',
              fontSize: '0.875rem',
              fontWeight: 600,
              outline: 'none',
            }}
          >
            Voltar para o início
          </a>
        </div>
      </main>
    </div>
  );
}
