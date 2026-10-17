import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { exigirSessao } from '@/lib/sessao';
import { lojaDoUsuario, contarProdutos } from '@provotica/db';
import { limiteArmacoes } from '@provotica/billing';
import { ProdutoForm } from '../produto-form';

export default async function NovoProdutoPage() {
  const sessao = await exigirSessao();
  const loja = await lojaDoUsuario(sessao.usuario.id);

  if (!loja) {
    redirect('/painel');
  }

  const planoId = loja.plano || 'essencial';
  const limite = limiteArmacoes(planoId);
  const contagem = await contarProdutos(loja.id);

  if (limite !== null && contagem >= limite) {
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
          <h1 style={{ marginTop: 8, marginBottom: 4 }}>Adicionar Óculos</h1>
        </div>

        <div className="card" style={{ padding: '32px 20px', textAlign: 'center' }}>
          <div className="alert-warning" style={{ display: 'inline-block', marginBottom: 16 }}>
            Limite do plano atingido
          </div>
          <p className="text-muted" style={{ maxWidth: 460, margin: '0 auto 20px auto' }}>
            Sua loja já atingiu o limite de {limite} armações cadastradas para o
            plano {planoId.charAt(0).toUpperCase() + planoId.slice(1)}.
          </p>
          <Link href="/painel" className="btn btn-primary">
            Voltar para as armações
          </Link>
        </div>
      </div>
    );
  }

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
        <h1 style={{ marginTop: 8, marginBottom: 4 }}>Adicionar Óculos</h1>
        <p className="text-muted" style={{ margin: 0, fontSize: '0.9375rem' }}>
          Cadastre uma nova armação preenchendo as informações e imagens abaixo.
        </p>
      </div>

      <ProdutoForm modo="criar" />
    </div>
  );
}
