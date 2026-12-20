import React from 'react';
import { redirect } from 'next/navigation';
import { exigirSessao } from '@/lib/sessao';
import { resolverLojaAtivaDoUsuario } from '@/lib/loja-da-sessao';
import { obterAcessoDaLoja, limiteArmacoes, PLANOS, type PlanoId } from '@/lib/billing';
import { gerar3dHabilitado } from '@/lib/gerar-3d';
import { IndicadoresCliente } from './indicadores-cliente';
import {
  obterIndicadoresDaLoja,
  type DiasIndicadores,
} from '@/app/api/indicadores/obter-indicadores';

import '../painel-paginas.css';
import './indicadores.css';

export const dynamic = 'force-dynamic';

interface PageProps {
  searchParams?: Promise<{ dias?: string }> | { dias?: string };
}

export default async function IndicadoresPage({ searchParams }: PageProps) {
  const sessao = await exigirSessao();
  const loja = await resolverLojaAtivaDoUsuario(sessao.usuario.id);

  if (!loja) {
    redirect('/cadastro');
  }

  const resolvedParams = searchParams ? await searchParams : {};
  const diasParam = resolvedParams?.dias;
  let dias: DiasIndicadores = 30;
  if (diasParam === '7' || diasParam === '30' || diasParam === '90') {
    dias = Number(diasParam) as DiasIndicadores;
  }

  const { assinatura } = await obterAcessoDaLoja(loja.id);
  const planoId: PlanoId = (assinatura?.planoId as PlanoId) || 'vitrine';
  const planoInfo = PLANOS[planoId] || PLANOS.vitrine;
  const limite = limiteArmacoes(planoId);

  const dadosIniciais = await obterIndicadoresDaLoja(loja.id, dias);

  return (
    <IndicadoresCliente
      dados={dadosIniciais}
      mostrarCreditos={gerar3dHabilitado()}
      slugLoja={loja.slug}
      nomePlano={planoInfo.nome}
      limiteArmacoes={limite}
    />
  );
}
