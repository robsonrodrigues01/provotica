import React from 'react';
import Link from 'next/link';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { exigirSessao } from '@/lib/sessao';
import { lojaDoUsuario } from '@provotica/db';
import { obterDependenciasBilling } from '@/lib/billing';
import { acessoDaAssinatura } from '@provotica/billing';
import { BotaoSair } from './botao-sair';
import { BotaoCopiarUrl } from './botao-copiar-url';
import { PainelNav } from './painel-nav';

function formatarDataHoraSP(data: Date | string | null): string {
  if (!data) return '';
  const d = data instanceof Date ? data : new Date(data);
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export default async function PainelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sessao = await exigirSessao();
  const loja = await lojaDoUsuario(sessao.usuario.id);

  if (!loja) {
    redirect('/cadastro');
  }

  const cabecalhos = await headers();
  const pathname = cabecalhos.get('x-pathname') || '';

  const deps = obterDependenciasBilling();
  const agora = deps.agora();
  const assinatura = await deps.repo.assinaturaDaLoja(loja.id);
  const acesso = acessoDaAssinatura(assinatura, agora);

  // Gating de rotas do painel
  const naTelaContratar = pathname === '/painel/contratar' || pathname.startsWith('/painel/contratar');
  const naTelaPlano = pathname === '/painel/plano-e-cobranca' || pathname.startsWith('/painel/plano-e-cobranca');

  // Gating de rotas do painel: contratar e plano-e-cobranca nunca ficam inacessiveis
  if (acesso === 'aguardando_pagamento') {
    if (!naTelaContratar && !naTelaPlano) {
      redirect('/painel/contratar');
    }
  } else if (acesso === 'painel_bloqueado') {
    if (!naTelaPlano && !naTelaContratar) {
      redirect('/painel/plano-e-cobranca');
    }
  } else if (acesso === 'fora_do_ar') {
    if (!naTelaPlano && !naTelaContratar) {
      if (assinatura?.status === 'aguardando_pagamento') {
        redirect('/painel/contratar');
      } else {
        redirect('/painel/plano-e-cobranca');
      }
    }
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Faixa vermelha de aviso de pagamento em atraso com painel bloqueado */}
      {acesso === 'painel_bloqueado' && (
        <aside
          role="alert"
          style={{
            backgroundColor: '#FEF2F2',
            borderBottom: '1px solid #FCA5A5',
            color: '#991B1B',
            padding: '12px 16px',
            fontSize: '0.9375rem',
            fontWeight: 600,
            textAlign: 'center',
          }}
        >
          Pagamento em atraso: o painel está bloqueado. Seu catálogo continua no ar até{' '}
          {assinatura?.foraDoArEm ? formatarDataHoraSP(assinatura.foraDoArEm) : 'breve'}.
        </aside>
      )}

      {/* Faixa vermelha de aviso quando ja passou o prazo de tolerancia e a loja saiu do ar */}
      {acesso === 'fora_do_ar' && assinatura?.status === 'em_atraso' && (
        <aside
          role="alert"
          style={{
            backgroundColor: '#FEF2F2',
            borderBottom: '1px solid #FCA5A5',
            color: '#991B1B',
            padding: '12px 16px',
            fontSize: '0.9375rem',
            fontWeight: 600,
            textAlign: 'center',
          }}
        >
          Pagamento em atraso: o painel está bloqueado e seu catálogo está fora do ar.
        </aside>
      )}

      {/* Faixa amarela de aviso de cancelamento agendado */}
      {assinatura?.status === 'cancelamento_agendado' && assinatura.periodoFim && (
        <aside
          role="status"
          style={{
            backgroundColor: '#FEFCE8',
            borderBottom: '1px solid #FDE047',
            color: '#854D0E',
            padding: '12px 16px',
            fontSize: '0.9375rem',
            fontWeight: 600,
            textAlign: 'center',
          }}
        >
          Seu plano termina em {formatarDataHoraSP(assinatura.periodoFim)}.
        </aside>
      )}

      <header
        style={{
          borderBottom: '1px solid var(--border)',
          backgroundColor: 'var(--surface)',
          position: 'sticky',
          top: 0,
          zIndex: 40,
        }}
      >
        <div
          style={{
            maxWidth: 1040,
            margin: '0 auto',
            padding: '12px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          {/* Linha principal: Nome da loja e Ações */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
              <Link
                href="/painel"
                style={{
                  textDecoration: 'none',
                  color: 'var(--text)',
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: 8,
                  minWidth: 0,
                }}
              >
                <span
                  style={{
                    fontFamily: 'Outfit, sans-serif',
                    fontWeight: 700,
                    fontSize: '1.25rem',
                    letterSpacing: '-0.025em',
                    color: 'var(--text)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {loja ? loja.nome : 'Painel'}
                </span>
              </Link>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              {loja && <BotaoCopiarUrl slug={loja.slug} />}
              <BotaoSair />
            </div>
          </div>

          {/* Linha secundária: Navegação */}
          {loja && (
            <div style={{ display: 'flex', alignItems: 'center', overflowX: 'auto', paddingBottom: 2 }}>
              <PainelNav />
            </div>
          )}
        </div>
      </header>

      <main style={{ flex: 1, padding: '24px 16px' }}>
        {children}
      </main>
    </div>
  );
}
