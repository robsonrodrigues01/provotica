import React from 'react';
import { notFound } from 'next/navigation';
import { carregarCatalogo, verificarDisponibilidadeLoja } from '@/lib/catalogo-publico';
import { prefixoDoCatalogo } from '@/lib/catalogo-endereco';
import { CatalogoCliente } from './catalogo-cliente';

interface LojaPageProps {
  params: Promise<{ slug: string }> | { slug: string };
}

export default async function LojaPage({ params }: LojaPageProps) {
  const resolvedParams = await params;
  const slug = resolvedParams.slug;

  const disp = await verificarDisponibilidadeLoja(slug);
  if (!disp.disponivel) {
    return null;
  }

  const catalogo = await carregarCatalogo(slug);

  if (!catalogo) {
    notFound();
  }

  if (catalogo.produtos.length === 0) {
    return (
      <main style={{ width: '100%' }}>
        <section className="cat-vazio">
          <h2>Esta ótica ainda não publicou armações.</h2>
          <p>Novos modelos serão adicionados em breve.</p>
        </section>
      </main>
    );
  }

  return <CatalogoCliente catalogo={catalogo} prefixo={await prefixoDoCatalogo(slug)} />;
}
