import React from 'react';
import Link from 'next/link';
import { exigirSessao } from '@/lib/sessao';
import { lojaDoUsuario, obterConfiguracoes } from '@provotica/db';
import { criarArmazenamento } from '@provotica/storage';
import { ConfiguracoesForm } from './configuracoes-form';

export default async function ConfiguracoesPage() {
  const sessao = await exigirSessao();
  const loja = await lojaDoUsuario(sessao.usuario.id);

  if (!loja) {
    return (
      <div className="page-container">
        <section className="card" style={{ textAlign: 'center', padding: '36px 20px' }}>
          <h2>Nenhuma ótica cadastrada</h2>
          <p className="text-muted" style={{ marginBottom: 24 }}>
            Esta conta ainda não possui uma ótica vinculada.
          </p>
          <Link href="/cadastro" className="btn btn-primary">
            Cadastrar Ótica
          </Link>
        </section>
      </div>
    );
  }

  const config = await obterConfiguracoes(loja.id);
  const storage = criarArmazenamento();
  const urlLogoInicial = config.logoChave ? storage.urlPublica(config.logoChave) : null;

  return (
    <div style={{ maxWidth: 760, margin: '0 auto', width: '100%' }}>
      <header className="page-header-start" style={{ marginBottom: 24 }}>
        <h1>Configurações da Ótica</h1>
        <p className="text-muted">
          Gerencie a identidade visual e as opções do catálogo da sua ótica
        </p>
      </header>

      <ConfiguracoesForm
        loja={{ id: loja.id, slug: loja.slug, nome: loja.nome }}
        configuracoesIniciais={{
          corPrincipal: config.corPrincipal || '#002BFD',
          layout: config.layout || 'classico',
          logoChave: config.logoChave || null,
          urlLogo: urlLogoInicial,
          freteAtivo: Boolean(config.freteAtivo),
          freteTexto: config.freteTexto || '',
          freteRegiao: config.freteRegiao || '',
          mostrarPreco: config.mostrarPreco !== undefined ? Boolean(config.mostrarPreco) : true,
          mostrarDesconto: config.mostrarDesconto !== undefined ? Boolean(config.mostrarDesconto) : true,
          mensagemQueroEste: config.mensagemQueroEste || 'Olá! Tenho interesse neste modelo.',
        }}
      />
    </div>
  );
}
