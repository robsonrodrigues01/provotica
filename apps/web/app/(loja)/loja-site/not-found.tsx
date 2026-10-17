import React from 'react';

export default function LojaSiteNotFound() {
  return (
    <div
      style={{
        width: '100%',
        maxWidth: 600,
        margin: '64px auto',
        padding: '0 16px',
        boxSizing: 'border-box',
      }}
    >
      <section
        className="cat-vazio"
        style={{
          textAlign: 'center',
          padding: '48px 24px',
        }}
      >
        <h1
          style={{
            fontSize: '1.75rem',
            fontFamily: 'Outfit, sans-serif',
            marginBottom: '12px',
          }}
        >
          Loja não encontrada
        </h1>
        <p style={{ color: 'var(--muted, #595F70)', margin: '0 0 24px 0' }}>
          O endereço que você tentou acessar não existe, foi desativado ou alterado.
        </p>
        <a
          href="http://app.localhost:3000"
          className="cat-chip"
          style={{
            display: 'inline-flex',
            textDecoration: 'none',
          }}
        >
          Ir para a Provótica
        </a>
      </section>
    </div>
  );
}
