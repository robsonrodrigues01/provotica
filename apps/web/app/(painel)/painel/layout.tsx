import React from 'react';
import Link from 'next/link';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { exigirSessao } from '@/lib/sessao';
import { resolverLojaAtivaDoUsuario } from '@/lib/loja-da-sessao';
import { lojasDoUsuario } from '@provotica/db';
import { obterDependenciasBilling } from '@/lib/billing';
import { acessoDaAssinatura } from '@provotica/billing';
import { gerar3dHabilitado } from '@/lib/gerar-3d';
import { BotaoSair } from './botao-sair';
import { BotaoCopiarUrl } from './botao-copiar-url';
import { PainelAbas, PainelMenuMovel, PainelNav } from './painel-nav';
import { SeletorLoja } from './seletor-loja';
import { urlCatalogo } from '@provotica/shared';
import './painel.css';
import { varsFontes } from '../../_identidade/fontes';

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

export default async function PainelLayout({ children }: { children: React.ReactNode }) {
  const sessao = await exigirSessao();
  const [loja, todasLojas] = await Promise.all([
    resolverLojaAtivaDoUsuario(sessao.usuario.id),
    lojasDoUsuario(sessao.usuario.id),
  ]);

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
  const naTelaLojas = pathname === '/painel/lojas' || pathname.startsWith('/painel/lojas');

  const naTelaOnboarding = pathname === '/painel/onboarding';

  // Gating de rotas do painel: contratar, plano-e-cobranca e minhas lojas nunca ficam inacessiveis
  if (acesso === 'aguardando_pagamento') {
    if (!naTelaContratar && !naTelaPlano && !naTelaLojas && !naTelaOnboarding) {
      redirect('/painel/contratar');
    }
  } else if (acesso === 'painel_bloqueado') {
    if (!naTelaPlano && !naTelaContratar && !naTelaLojas) {
      redirect('/painel/plano-e-cobranca');
    }
  } else if (acesso === 'fora_do_ar') {
    if (!naTelaPlano && !naTelaContratar && !naTelaLojas && !naTelaOnboarding) {
      if (assinatura?.status === 'aguardando_pagamento') {
        redirect('/painel/contratar');
      } else {
        redirect('/painel/plano-e-cobranca');
      }
    }
  }

  const urlDaLoja = urlCatalogo(loja.slug);
  const enderecoLoja = urlDaLoja.replace(/^https?:\/\//, '');

  return (
    <div className="pn-casca" style={varsFontes}>
      <aside className="pn-lado" aria-label="Menu do painel">
        <Link href="/painel" className="pn-logo" aria-label="Provótica, início do painel">
          <img src="/logo-provotica.png" alt="Provótica" width={152} height={26} />
        </Link>
        <div className="pn-loja">
          <b>{loja.nome}</b>
          <span>{enderecoLoja}</span>
          <SeletorLoja
            lojas={todasLojas.map((l) => ({ id: l.id, nome: l.nome, slug: l.slug }))}
            lojaAtivaId={loja.id}
          />
        </div>
        <PainelNav mostrarCreditos={gerar3dHabilitado()} />
        <div className="pn-pe">
          <BotaoCopiarUrl slug={loja.slug} url={urlDaLoja} />
          <BotaoSair />
        </div>
      </aside>

      <div className="pn-corpo">
        <header className="pn-topo-m">
          <Link href="/painel" aria-label="Provótica, início do painel">
            <img src="/logo-provotica.png" alt="Provótica" width={129} height={22} />
          </Link>
          <span className="pn-nome">{loja.nome}</span>
          <PainelMenuMovel>
            <BotaoSair />
          </PainelMenuMovel>
        </header>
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

        <main className="pn-main">{children}</main>
      </div>
      <PainelAbas mostrarCreditos={gerar3dHabilitado()} />
    </div>
  );
}
