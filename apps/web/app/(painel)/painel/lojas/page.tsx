import React from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { exigirSessao } from '@/lib/sessao';
import { resolverLojaAtivaDoUsuario } from '@/lib/loja-da-sessao';
import { obterAcessoDaLoja } from '@/lib/billing';
import { contarProdutos, lojasDoUsuario, saldoDaLoja } from '@provotica/db';
import { resumoCobrancaConsolidada, type PlanoId } from '@provotica/billing';
import { urlCatalogo } from '@provotica/shared';
import { LojasCliente, type LojaCardItem } from './lojas-cliente';
import '../painel-paginas.css';
import './lojas.css';

export const metadata: Metadata = { title: 'Minhas lojas' };
export const dynamic = 'force-dynamic';

function rotuloStatus(acesso: string): string {
  switch (acesso) {
    case 'liberado':
      return 'No ar';
    case 'painel_bloqueado':
      return 'Pagamento em atraso';
    case 'fora_do_ar':
      return 'Fora do ar';
    default:
      return 'Aguardando pagamento';
  }
}

export default async function LojasPage() {
  const sessao = await exigirSessao();
  const [lojas, lojaAtiva] = await Promise.all([
    lojasDoUsuario(sessao.usuario.id),
    resolverLojaAtivaDoUsuario(sessao.usuario.id),
  ]);

  if (!lojas.length || !lojaAtiva) {
    redirect('/cadastro');
  }

  const lojasDetalhadas: LojaCardItem[] = await Promise.all(
    lojas.map(async (loja) => {
      const [totalArmacoes, saldo, { acesso }] = await Promise.all([
        contarProdutos(loja.id),
        saldoDaLoja(loja.id),
        obterAcessoDaLoja(loja.id),
      ]);
      const urlLoja = urlCatalogo(loja.slug);
      return {
        id: loja.id,
        nome: loja.nome,
        slug: loja.slug,
        endereco: `${loja.slug}.provotica.com.br`,
        urlLoja,
        atual: loja.id === lojaAtiva.id,
        noAr: acesso === 'liberado',
        statusRotulo: rotuloStatus(acesso),
        totalArmacoes,
        saldoCreditos: saldo.total,
      };
    }),
  );

  const planoBase: PlanoId =
    lojaAtiva.plano === 'vitrine_anual' ? 'vitrine_anual' : 'vitrine';
  const cobranca = resumoCobrancaConsolidada({
    planoId: planoBase,
    lojasAtivas: Math.max(1, lojasDetalhadas.length),
  });

  return (
    <LojasCliente
      lojasIniciais={lojasDetalhadas}
      cobranca={{
        planoId: cobranca.planoId,
        lojasAtivas: cobranca.lojasAtivas,
        descontoAplicado: cobranca.descontoAplicado,
        percentualDesconto: cobranca.percentualDesconto,
        totalCentavos: cobranca.totalCentavos,
        economiaCentavos: cobranca.economiaCentavos,
        simulacaoDuasLojasMensalCentavos: cobranca.simulacaoDuasLojasMensalCentavos,
        simulacaoDuasLojasAnualCentavos: cobranca.simulacaoDuasLojasAnualCentavos,
      }}
      whatsappPadrao={lojaAtiva.whatsapp}
    />
  );
}
