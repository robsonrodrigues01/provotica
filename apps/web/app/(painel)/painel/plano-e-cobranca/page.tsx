import React from 'react';
import { redirect } from 'next/navigation';
import { exigirSessao } from '@/lib/sessao';
import { resolverLojaAtivaDoUsuario } from '@/lib/loja-da-sessao';
import { obterDependenciasBilling, ehModoTeste } from '@/lib/billing';
import { gerar3dHabilitado } from '@/lib/gerar-3d';
import { estadoDoPlano } from '@provotica/billing';
import { urlSite } from '@provotica/shared';
import { PlanoCliente } from './plano-cliente';

export const dynamic = 'force-dynamic';

function paraIso(d: Date | string | null | undefined): string | null {
  if (!d) return null;
  return typeof d === 'string' ? d : d.toISOString();
}

export default async function PlanoECobrancaPage() {
  const sessao = await exigirSessao();
  const loja = await resolverLojaAtivaDoUsuario(sessao.usuario.id);

  if (!loja) {
    redirect('/cadastro');
  }

  const deps = obterDependenciasBilling();
  const estado = await estadoDoPlano(deps, loja.id);
  const extrato = await deps.repo.extratoDaLoja(loja.id, { limite: 20 });

  return (
    <PlanoCliente
      assinatura={
        estado.assinatura
          ? {
              id: estado.assinatura.id,
              status: estado.assinatura.status,
              planoId: estado.assinatura.planoId,
              formaPagamento: estado.assinatura.formaPagamento,
              planoPendenteId: estado.assinatura.planoPendenteId,
            }
          : null
      }
      planoId={estado.planoId}
      status={estado.status}
      acesso={estado.acesso}
      proximaCobrancaEm={paraIso(estado.proximaCobrancaEm)}
      saldo={estado.saldo}
      cobrancas={estado.cobrancas.map((c) => ({
        id: c.id,
        tipo: c.tipo,
        status: c.status,
        valorCentavos: c.valorCentavos,
        criadaEm: paraIso(c.criadaEm) ?? new Date().toISOString(),
      }))}
      pedidosReembolso={estado.pedidosReembolso.map((p) => ({
        id: p.id || '',
        status: p.status,
        motivo: p.motivo,
        criadoEm: p.criadoEm
          ? typeof p.criadoEm === 'string'
            ? p.criadoEm
            : p.criadoEm.toISOString()
          : new Date().toISOString(),
      }))}
      extrato={extrato.map((m) => ({
        id: m.id || 0,
        origem: m.origem,
        tipo: m.tipo,
        quantidade: m.quantidade,
        referencia: m.referencia || null,
        criadoEm: m.criadoEm
          ? typeof m.criadoEm === 'string'
            ? m.criadoEm
            : m.criadoEm.toISOString()
          : new Date().toISOString(),
      }))}
      urlReembolso={urlSite('/reembolso')}
      reembolsoElegivel={estado.reembolsoElegivel}
      textoPoliticaReembolso={estado.textoPoliticaReembolso}
      ehModoTeste={ehModoTeste()}
      gerar3d={gerar3dHabilitado()}
    />
  );
}
