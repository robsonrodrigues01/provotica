import React from 'react';
import { redirect } from 'next/navigation';
import { exigirSessao } from '@/lib/sessao';
import { resolverLojaAtivaDoUsuario } from '@/lib/loja-da-sessao';
import { obterDependenciasBilling, ehModoTeste } from '@/lib/billing';
import { gerar3dHabilitado } from '@/lib/gerar-3d';
import { ContratarCliente } from './contratar-cliente';

export const dynamic = 'force-dynamic';

export default async function ContratarPage() {
  const sessao = await exigirSessao();
  const loja = await resolverLojaAtivaDoUsuario(sessao.usuario.id);

  if (!loja) {
    redirect('/cadastro');
  }

  const deps = obterDependenciasBilling();
  const assinatura = await deps.repo.assinaturaDaLoja(loja.id);
  const cobrancas = await deps.repo.cobrancasDaLoja(loja.id);

  const cobrancaPendente = cobrancas.find(
    (c) =>
      c.status === 'pendente' &&
      (c.tipo === 'assinatura' || c.tipo === 'mensalidade_pix')
  );

  const cobrancaInicial = cobrancaPendente
    ? {
        id: cobrancaPendente.id,
        brCode: cobrancaPendente.brCode || null,
        brCodeImagemBase64:
          cobrancaPendente.brCodeImagem ||
          (cobrancaPendente as any).brCodeImagemBase64 ||
          null,
        expiraEm: cobrancaPendente.expiraEm
          ? cobrancaPendente.expiraEm instanceof Date
            ? cobrancaPendente.expiraEm.toISOString()
            : String(cobrancaPendente.expiraEm)
          : null,
        status: cobrancaPendente.status,
        valorCentavos: cobrancaPendente.valorCentavos,
      }
    : null;

  return (
    <ContratarCliente
      planoInicialId={assinatura?.planoId || 'vitrine'}
      cobrancaInicial={cobrancaInicial}
      ehModoTeste={ehModoTeste()}
      nomeLoja={loja.nome}
      mostrarCreditos={gerar3dHabilitado()}
    />
  );
}
