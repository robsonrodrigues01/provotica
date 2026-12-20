import React from 'react';
import { redirect } from 'next/navigation';
import { exigirSessao } from '@/lib/sessao';
import { resolverLojaAtivaDoUsuario } from '@/lib/loja-da-sessao';
import { urlCatalogo } from '@provotica/shared';
import { BotaoCopiarUrl } from '../botao-copiar-url';
import { FormularioTrocaEndereco } from './formulario-troca';
import '../painel-paginas.css';
import './endereco.css';

export default async function TrocaEnderecoPage() {
  const sessao = await exigirSessao();
  const loja = await resolverLojaAtivaDoUsuario(sessao.usuario.id);
  if (!loja) redirect('/cadastro');

  const url = urlCatalogo(loja.slug);
  const endereco = url.replace(/^https?:\/\//, '');
  const exemplo = urlCatalogo('novo-nome-da-loja').replace(/^https?:\/\//, '');

  return (
    <div className="pn-pagina pn-endereco">
      <header>
        <h1>Endereço da loja</h1>
        <p className="text-muted">O link que você divulga para os clientes.</p>
      </header>

      <section className="card pn-pilha">
        <div>
          <h2>Endereço atual</h2>
          <a href={url} target="_blank" rel="noreferrer" className="pn-endereco-link">{endereco}</a>
        </div>
        <FormularioTrocaEndereco slugAtual={loja.slug} exemploEndereco={exemplo} />
      </section>

      <section className="card pn-pilha">
        <h2>Compartilhar a loja</h2>
        <div className="pn-linha pn-espalhar">
          <a href={url} target="_blank" rel="noreferrer" className="pn-endereco-link">{url}</a>
          <BotaoCopiarUrl slug={loja.slug} url={url} />
        </div>
        <p className="text-muted">Coloque este link na bio do Instagram, no Google e no WhatsApp da loja.</p>
      </section>
    </div>
  );
}
