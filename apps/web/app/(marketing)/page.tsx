import React from 'react';
import { RodapeLegal } from '@/components/rodape-legal';

export default function MarketingPage() {
  return (
    <div className="page-container" style={{ maxWidth: 640 }}>
      <header className="page-header" style={{ marginBottom: 36, marginTop: 24 }}>
        <h1 style={{ fontSize: 'clamp(2.25rem, 6vw, 3rem)' }}>Provótica</h1>
        <p className="text-muted" style={{ fontSize: '1.125rem', maxWidth: 480, margin: '0 auto 24px auto' }}>
          Plataforma SaaS para óticas modernas com catálogo digital e provador virtual.
        </p>

        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
          <a href="http://app.localhost:3000/cadastro" className="btn btn-primary">
            Cadastrar minha ótica
          </a>
          <a href="http://app.localhost:3000/entrar" className="btn btn-secondary">
            Acessar painel
          </a>
        </div>
      </header>

      <main className="form-stack">
        <section className="card">
          <h2>Catálogo Digital Exclusivo</h2>
          <p className="text-muted" style={{ marginBottom: 0 }}>
            Seu próprio endereço na web com visual elegante, responsivo e adaptado para navegação rápida no celular.
          </p>
        </section>

        <section className="card">
          <h2>Provador Virtual Integrado</h2>
          <p className="text-muted" style={{ marginBottom: 0 }}>
            Permita que seus clientes experimentem armações online com tecnologia 3D e visualização em tempo real.
          </p>
        </section>

        <section className="card">
          <h2>Painel Simples e Rápido</h2>
          <p className="text-muted" style={{ marginBottom: 0 }}>
            Gerencie sua loja, configure seu endereço e acompanhe seus produtos em uma interface limpa e intuitiva.
          </p>
        </section>
      </main>

      <footer style={{ marginTop: 48, textAlign: 'center', color: 'var(--muted)' }}>
        <RodapeLegal />
      </footer>
    </div>
  );
}
