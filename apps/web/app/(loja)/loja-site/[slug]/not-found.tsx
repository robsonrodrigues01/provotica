import React from 'react';

export default function LojaNotFound() {
  return (
    <div className="page-container">
      <main className="card" style={{ textAlign: 'center', padding: '48px 24px', marginTop: 40 }}>
        <h1 style={{ fontSize: '3rem', color: 'var(--action)' }}>404</h1>
        <h2>Loja não encontrada</h2>
        <p className="text-muted" style={{ maxWidth: 360, margin: '0 auto 24px auto' }}>
          O endereço que você tentou acessar não existe ou foi alterado pelo proprietário.
        </p>
        <a href="http://app.localhost:3000" className="btn btn-primary">
          Ir para a Provótica
        </a>
      </main>
    </div>
  );
}
