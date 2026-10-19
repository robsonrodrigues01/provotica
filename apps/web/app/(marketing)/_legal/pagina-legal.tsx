import React from 'react';
import { urlSite } from '@provotica/shared';
import { RodapeLegal } from '@/components/rodape-legal';

interface PaginaLegalProps {
  titulo: string;
  subtitulo?: string;
  dataAtualizacao?: string;
  children: React.ReactNode;
}

export function PaginaLegal({
  titulo,
  subtitulo,
  dataAtualizacao = 'Outubro de 2026',
  children,
}: PaginaLegalProps) {
  return (
    <div
      style={{
        width: '100%',
        maxWidth: '70ch',
        margin: '0 auto',
        padding: '32px 16px 48px 16px',
        boxSizing: 'border-box',
        color: 'var(--text, #11131B)',
        backgroundColor: 'var(--background, #FAFAF6)',
        lineHeight: 1.6,
        overflowX: 'hidden',
      }}
    >
      <div style={{ marginBottom: '20px' }}>
        <a
          href={urlSite('/')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            minHeight: '44px',
            color: 'var(--action, #002BFD)',
            textDecoration: 'underline',
            fontSize: '0.9375rem',
            fontWeight: 600,
          }}
        >
          Voltar para o início
        </a>
      </div>

      <div
        role="note"
        style={{
          backgroundColor: '#FFF4DC',
          color: '#855600',
          border: '1px solid #FFE0A3',
          borderRadius: 'var(--radius-control, 12px)',
          padding: '12px 16px',
          fontSize: '0.875rem',
          fontWeight: 600,
          lineHeight: 1.4,
          marginBottom: '24px',
          boxSizing: 'border-box',
        }}
      >
        Rascunho para revisão jurídica. Este texto ainda não foi revisado por advogado.
      </div>

      <header style={{ marginBottom: '32px' }}>
        <h1
          style={{
            fontFamily: "'Outfit', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
            fontSize: 'clamp(1.75rem, 4vw, 2.25rem)',
            fontWeight: 700,
            lineHeight: 1.2,
            letterSpacing: '-0.035em',
            margin: '0 0 8px 0',
            color: 'var(--text, #11131B)',
          }}
        >
          {titulo}
        </h1>
        {subtitulo && (
          <p
            className="text-muted"
            style={{
              fontSize: '1rem',
              margin: '0 0 4px 0',
              color: 'var(--muted, #595F70)',
            }}
          >
            {subtitulo}
          </p>
        )}
        <p
          className="text-muted"
          style={{
            fontSize: '0.875rem',
            margin: 0,
            color: 'var(--muted, #595F70)',
          }}
        >
          Última atualização: {dataAtualizacao}
        </p>
      </header>

      <main
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        {children}
      </main>

      <footer
        style={{
          marginTop: '48px',
          paddingTop: '24px',
          borderTop: '1px solid var(--border, #D8DCE6)',
        }}
      >
        <RodapeLegal />
      </footer>
    </div>
  );
}

export default PaginaLegal;
