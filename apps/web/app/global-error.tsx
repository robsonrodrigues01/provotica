'use client';

import React from 'react';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="pt-BR">
      <body
        style={{
          margin: 0,
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          background: '#FAFAF6',
          color: '#11131B',
        }}
      >
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px 16px',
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
              border: '1px solid #D8DCE6',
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
              Erro inesperado
            </p>
            <h1
              style={{
                fontSize: 'clamp(1.5rem, 4vw, 2rem)',
                fontWeight: 700,
                margin: '0 0 16px 0',
                lineHeight: 1.25,
                color: '#11131B',
              }}
            >
              Algo deu errado do nosso lado
            </h1>
            <p
              style={{
                fontSize: '1rem',
                lineHeight: 1.5,
                color: '#595F70',
                maxWidth: 360,
                margin: '0 auto 32px auto',
              }}
            >
              Tivemos uma instabilidade no carregamento da aplicação. Por favor, tente novamente.
            </p>
            <button
              type="button"
              onClick={() => reset()}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: 44,
                padding: '10px 24px',
                borderRadius: 8,
                border: 'none',
                cursor: 'pointer',
                backgroundColor: '#002BFD',
                color: '#FAFAF6',
                fontSize: '0.9375rem',
                fontWeight: 600,
                outline: 'none',
              }}
            >
              Tentar de novo
            </button>
          </main>
        </div>
      </body>
    </html>
  );
}
