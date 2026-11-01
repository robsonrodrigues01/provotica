'use client';

import React from 'react';

// Ultimo recurso: substitui o layout inteiro, entao leva os estilos da marca inline.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="pt-BR">
      <body style={{ margin: 0, fontFamily: 'Inter, system-ui, sans-serif', background: '#0028FD', color: '#FBFAF4' }}>
        <main
          style={{
            minHeight: '100vh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 20,
            padding: '32px 24px',
            textAlign: 'center',
            boxSizing: 'border-box',
          }}
        >
          <img src="/logo-provotica.png" alt="Provótica" width={175} height={30} style={{ height: 30, width: 'auto' }} />
          <h1 style={{ margin: 0, fontSize: 'clamp(1.75rem, 5vw, 2.5rem)', lineHeight: 1.1, fontStyle: 'italic', fontWeight: 800 }}>
            Algo deu errado do nosso lado
          </h1>
          <p style={{ margin: 0, maxWidth: 480, lineHeight: 1.5, color: '#E4E8FF' }}>
            Já fomos avisados. Tente de novo em instantes. Se continuar, fale com a gente e informe o código abaixo.
          </p>
          {error.digest ? <p style={{ margin: 0, fontSize: 13, color: '#C9D0F5' }}>Código do erro: {error.digest}</p> : null}
          <button
            type="button"
            onClick={reset}
            style={{
              minHeight: 48,
              padding: '0 28px',
              borderRadius: 14,
              border: 0,
              background: '#D8FB26',
              color: '#06113D',
              fontSize: 16,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Tentar de novo
          </button>
        </main>
      </body>
    </html>
  );
}
