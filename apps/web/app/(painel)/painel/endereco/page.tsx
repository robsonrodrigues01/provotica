import React from 'react';
import Link from 'next/link';
import { exigirSessao } from '@/lib/sessao';
import { lojaDoUsuario } from '@provotica/db';
import { FormularioTrocaEndereco } from './formulario-troca';

export default async function TrocaEnderecoPage() {
  const sessao = await exigirSessao();
  const loja = await lojaDoUsuario(sessao.usuario.id);

  return (
    <div className="page-container">
      <header className="page-header-start">
        <h1>Trocar Endereço da Ótica</h1>
        <p className="text-muted">
          Atualize o endereço web do catálogo da sua loja
        </p>
      </header>

      {/* Aviso em destaque sobre desativação imediata e bloqueio de 30 dias */}
      <div role="note" className="alert-warning">
        <strong>Atenção importante:</strong> Ao confirmar a troca, o endereço antigo para de funcionar na mesma hora e fica bloqueado por 30 dias para uso por outras óticas. O novo endereço entrará em vigor imediatamente.
      </div>

      {!loja ? (
        <section className="card" style={{ textAlign: 'center', padding: '36px 20px' }}>
          <p className="text-muted" style={{ marginBottom: 20 }}>
            Nenhuma ótica cadastrada para esta conta.
          </p>
          <Link href="/cadastro" className="btn btn-primary">
            Cadastrar ótica
          </Link>
        </section>
      ) : (
        <section className="card">
          <FormularioTrocaEndereco slugAtual={loja.slug} />
        </section>
      )}
    </div>
  );
}
