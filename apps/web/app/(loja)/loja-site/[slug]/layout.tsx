import React from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import '@provotica/themes/catalogo-base.css';
import '@provotica/themes/layouts/classico.css';
import '@provotica/themes/layouts/moderno.css';
import '@provotica/themes/layouts/minimalista.css';
import { obterLayoutVisual, corTextoSobre } from '@provotica/themes';
import { carregarCatalogo } from '@/lib/catalogo-publico';

interface LojaLayoutProps {
  children: React.ReactNode;
  params: Promise<{ slug: string }> | { slug: string };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }> | { slug: string };
}): Promise<Metadata> {
  const resolvedParams = await params;
  const catalogo = await carregarCatalogo(resolvedParams.slug);

  if (!catalogo) {
    return {
      title: 'Loja não encontrada',
    };
  }

  const primeiraFoto =
    catalogo.produtos[0]?.urlFotoFrente || catalogo.config.urlLogo || undefined;

  return {
    title: catalogo.loja.nome,
    description: `Catálogo digital de armações e óculos da ${catalogo.loja.nome}`,
    openGraph: {
      title: catalogo.loja.nome,
      description: `Catálogo digital de armações e óculos da ${catalogo.loja.nome}`,
      images: primeiraFoto ? [{ url: primeiraFoto }] : [],
    },
  };
}

export default async function LojaLayout({
  children,
  params,
}: LojaLayoutProps) {
  const resolvedParams = await params;
  const catalogo = await carregarCatalogo(resolvedParams.slug);

  if (!catalogo) {
    notFound();
  }

  const layoutVisual = obterLayoutVisual(catalogo.config.layout);
  const corPrincipal = catalogo.config.corPrincipal || '#002BFD';
  const corTexto = corTextoSobre(corPrincipal);

  return (
    <div
      className="cat"
      data-layout={layoutVisual.id}
      style={
        {
          '--loja-cor': corPrincipal,
          '--loja-cor-texto': corTexto,
        } as React.CSSProperties
      }
    >
      <header className="cat-cabecalho">
        {catalogo.config.urlLogo ? (
          <a
            href="/"
            className="cat-card-link"
            style={{ width: 'auto', height: 'auto', display: 'inline-flex' }}
          >
            <img
              src={catalogo.config.urlLogo}
              alt={catalogo.loja.nome}
              className="cat-logo"
            />
          </a>
        ) : (
          <a href="/" style={{ textDecoration: 'none', color: 'inherit' }}>
            <span className="cat-nome">{catalogo.loja.nome}</span>
          </a>
        )}
        <div className="cat-acoes">
          {catalogo.produtos.length > 0 && (
            <span className="cat-cabecalho-contagem">
              {catalogo.produtos.length === 1
                ? '1 armação'
                : `${catalogo.produtos.length} armações`}
            </span>
          )}
        </div>
      </header>

      {catalogo.config.freteAtivo &&
        (catalogo.config.freteTexto || catalogo.config.freteRegiao) && (
          <aside className="cat-frete" aria-label="Condições de frete">
            {catalogo.config.freteTexto && (
              <span className="cat-frete-texto">{catalogo.config.freteTexto}</span>
            )}
            {catalogo.config.freteRegiao && (
              <span className="cat-frete-regiao">{catalogo.config.freteRegiao}</span>
            )}
          </aside>
        )}

      {children}

      <footer className="cat-rodape">
        <p style={{ margin: 0 }}>Catálogo digital por Provótica</p>
      </footer>
    </div>
  );
}
