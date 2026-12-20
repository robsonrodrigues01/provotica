import React from 'react';
import { redirect } from 'next/navigation';
import { urlCatalogo } from '@provotica/shared';
import { exigirSessao } from '@/lib/sessao';
import { resolverLojaAtivaDoUsuario } from '@/lib/loja-da-sessao';
import { obterConfiguracoes } from '@provotica/db';
import { criarArmazenamento } from '@provotica/storage';
import { ConfiguracoesForm } from './configuracoes-form';
import '../painel-paginas.css';
import './configuracoes.css';

export default async function ConfiguracoesPage() {
  const sessao = await exigirSessao();
  const loja = await resolverLojaAtivaDoUsuario(sessao.usuario.id);

  if (!loja) redirect('/cadastro');

  const config = await obterConfiguracoes(loja.id);
  const storage = criarArmazenamento();
  const urlLogoInicial = config.logoChave ? storage.urlPublica(config.logoChave) : null;

  return (
    <ConfiguracoesForm
        loja={{ nome: loja.nome, whatsapp: loja.whatsapp, url: urlCatalogo(loja.slug) }}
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
  );
}
