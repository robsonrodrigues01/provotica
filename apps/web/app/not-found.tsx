import React from 'react';

export default function NotFound() {
  return (
    <div className="page-container">
      <main className="card" style={{ textAlign: 'center', padding: '48px 24px', marginTop: 40 }}>
        <h1 style={{ fontSize: '3rem', color: 'var(--action)' }}>404</h1>
        <h2>Página ou loja não encontrada</h2>
        <p className="text-muted" style={{ maxWidth: 360, margin: '0 auto 24px auto' }}>
          O endereço solicitado não foi encontrado em nosso sistema.
        </p>
        <a href="/" className="btn btn-primary">
          Voltar ao início
        </a>
      </main>
    </div>
  );
}
