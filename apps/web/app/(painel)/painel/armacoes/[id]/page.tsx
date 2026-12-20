import React from 'react';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { exigirSessao } from '@/lib/sessao';
import { resolverLojaAtivaDoUsuario } from '@/lib/loja-da-sessao';
import { obterCadastro } from '@provotica/db';
import { urlCatalogo } from '@provotica/shared';
import { obterDependenciasBilling } from '@/lib/billing';
import { cadastroParaApi } from '@/lib/cadastro-guiado';
import { gerar3dHabilitado } from '@/lib/gerar-3d';
import { Assistente } from './assistente';
import '../armacoes.css';

export const metadata: Metadata = { title: 'Cadastrar armação' };
export const dynamic = 'force-dynamic';

export default async function CadastrarArmacaoPage({ params }: { params: Promise<{ id: string }> }) {
  const sessao = await exigirSessao();
  const loja = await resolverLojaAtivaDoUsuario(sessao.usuario.id);
  if (!loja) redirect('/cadastro');

  const { id } = await params;
  const cadastro = await obterCadastro(loja.id, id).catch(() => null);
  if (!cadastro) notFound();

  const saldo = await obterDependenciasBilling().repo.saldoDaLoja(loja.id);

  return <Assistente inicial={cadastroParaApi(cadastro)} saldo={saldo.total} gerar3d={gerar3dHabilitado()} urlLoja={urlCatalogo(loja.slug)} />;
}
