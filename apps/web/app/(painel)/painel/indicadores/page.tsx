import React from 'react';
import { redirect } from 'next/navigation';
import { exigirSessao } from '@/lib/sessao';
import { lojaDoUsuario } from '@provotica/db';
import { obterAcessoDaLoja, limiteArmacoes, PLANOS, type PlanoId } from '@/lib/billing';
import { IndicadoresCliente } from './indicadores-cliente';
import {
  obterIndicadoresDaLoja,
  type DiasIndicadores,
} from '@/app/api/indicadores/obter-indicadores';

export const dynamic = 'force-dynamic';

interface PageProps {
  searchParams?: Promise<{ dias?: string }> | { dias?: string };
}

export default async function IndicadoresPage({ searchParams }: PageProps) {
  const sessao = await exigirSessao();
  const loja = await lojaDoUsuario(sessao.usuario.id);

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
  const planoId: PlanoId = (assinatura?.planoId as PlanoId) || 'essencial';
  const planoInfo = PLANOS[planoId] || PLANOS.essencial;
  const limite = limiteArmacoes(planoId);

  const dadosIniciais = await obterIndicadoresDaLoja(loja.id, dias);

  return (
    <IndicadoresCliente
      dadosIniciais={dadosIniciais}
      slugLoja={loja.slug}
      planoId={planoId}
      nomePlano={planoInfo.nome}
      limiteArmacoes={limite}
    />
  );
}
