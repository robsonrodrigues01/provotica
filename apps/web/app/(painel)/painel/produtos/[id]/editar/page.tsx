import React from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { exigirSessao } from '@/lib/sessao';
import { lojaDoUsuario, obterProduto } from '@provotica/db';
import { obterArmazenamento, formatarProdutoDetalhes } from '@/lib/produtos-api';
import { ProdutoForm } from '../../produto-form';

interface EditarProdutoPageProps {
  params: Promise<{ id: string }>;
}

export default async function EditarProdutoPage({
  params,
}: EditarProdutoPageProps) {
  const { id } = await params;
  const sessao = await exigirSessao();
  const loja = await lojaDoUsuario(sessao.usuario.id);

  if (!loja) {
    redirect('/painel');
  }

  const produto = await obterProduto(loja.id, id);
  if (!produto) {
    notFound();
  }

  const armazenamento = obterArmazenamento();
  const produtoFormatado = formatarProdutoDetalhes(produto, armazenamento);

  return (
    <div style={{ maxWidth: 840, margin: '0 auto', width: '100%' }}>
      <div style={{ marginBottom: 24 }}>
        <Link
          href="/painel"
          className="text-muted"
          style={{ fontSize: '0.875rem', textDecoration: 'none' }}
        >
          ← Voltar ao painel
        </Link>
        <h1 style={{ marginTop: 8, marginBottom: 4 }}>Editar Óculos</h1>
        <p className="text-muted" style={{ margin: 0, fontSize: '0.9375rem' }}>
          Atualize os dados e fotos do modelo {produto.nome}.
        </p>
      </div>

      <ProdutoForm modo="editar" produtoInicial={produtoFormatado} />
    </div>
  );
}
