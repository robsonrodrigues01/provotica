import { urlSite } from '@provotica/shared';
import React from 'react';

export default function LojaSiteNotFound() {
  return (
    <>
      <style>{`.nf-link:focus, .nf-link:focus-visible{outline:3px solid #002BFD !important;outline-offset:2px !important;}`}</style>
      <div
        style={{
          minHeight: '80vh',
          width: '100%',
          maxWidth: 540,
          margin: '0 auto',
          padding: '48px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxSizing: 'border-box',
        }}
      >
        <section
          className="cat-vazio"
          style={{
            width: '100%',
            textAlign: 'center',
            padding: '40px 24px',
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
              color: '#002BFD',
              margin: '0 0 12px 0',
            }}
          >
            Catálogo indisponível
          </p>
          <h1
            style={{
              fontSize: 'clamp(1.25rem, 3.5vw, 1.75rem)',
              fontFamily: 'Outfit, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
              fontWeight: 700,
              lineHeight: 1.3,
              color: 'var(--ink, #11131B)',
              margin: '0 0 16px 0',
            }}
          >
            Esta loja não existe ou mudou de endereço.
          </h1>
          <p
            style={{
              fontSize: '0.9375rem',
              lineHeight: 1.5,
              color: '#595F70',
              maxWidth: 380,
              margin: '0 auto 28px auto',
            }}
          >
            O catálogo solicitado não foi localizado em nossa rede. Confira se o endereço foi digitado corretamente ou conheça mais sobre o serviço.
          </p>
          <a
            href={urlSite('/')}
            className="cat-chip nf-link"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: 44,
              padding: '10px 24px',
              borderRadius: 8,
              backgroundColor: '#002BFD',
              color: '#FAFAF6',
              textDecoration: 'none',
              fontSize: '0.9375rem',
              fontWeight: 600,
            }}
          >
            Ir para a Provótica
          </a>
        </section>
      </div>
    </>
  );
}
