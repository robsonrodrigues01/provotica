import React from 'react';
import Link from 'next/link';

export default function InternoForbidden() {
  return (
    <main className="page-container" style={{ maxWidth: 520, paddingTop: 72 }}>
      <div className="card" style={{ textAlign: 'center' }}>
        <p className="int-pill int-pill-bad" style={{ marginBottom: 16 }}>
          403 · Acesso restrito
        </p>
        <h1>Área exclusiva da equipe Provótica</h1>
        <p className="text-muted">
          Sua conta não possui permissão de Operador interno para acessar esta área.
        </p>
        <div style={{ marginTop: 20 }}>
          <Link href="/" className="btn btn-primary">
            Voltar ao início
          </Link>
        </div>
      </div>
    </main>
  );
}
