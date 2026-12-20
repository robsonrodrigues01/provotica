import type { Metadata } from 'next';
import React from 'react';
import { consultarStatusServicos, type NivelStatus } from '@/lib/empresas-status';
import { linksEmpresas } from '../../_site/links';
import { PaginaEmpresas } from '../../_site/moldura';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Provótica — Status do serviço',
  description:
    'Acompanhe a disponibilidade em tempo real da API de geração de 3D, fila de produção, Embed CDN, Webhooks e Console.',
};

function classePonto(status: NivelStatus): string {
  if (status === 'operacional') return 'dot';
  if (status === 'degradado') return 'dot w';
  return 'dot b';
}

function classePill(status: NivelStatus): string {
  if (status === 'operacional') return 'pill pill-ok';
  if (status === 'degradado') return 'pill pill-warn';
  return 'pill pill-bad';
}

export default async function EmpresasStatusPage() {
  const relatorio = await consultarStatusServicos();

  return (
    <PaginaEmpresas ativo={linksEmpresas.status}>
      <section className="bg-blue" style={{ padding: '64px 0' }}>
        <div className="wrap col" style={{ gap: 16 }}>
          <span className="eyebrow">Status do serviço</span>
          <h1 className="h1" style={{ fontSize: 48, lineHeight: '50px' }}>
            {relatorio.geral.titulo}
          </h1>
          <p className="lead">
            Monitoramento em tempo real dos 5 componentes principais da plataforma B2B da Provótica.
          </p>
        </div>
      </section>

      <section className="sec-s" style={{ padding: '56px 0' }}>
        <div className="wrap col" style={{ gap: 16 }}>
          {relatorio.componentes.map((comp) => (
            <div key={comp.id} className="card card-w row" style={{ justifyContent: 'space-between' }}>
              <div className="row" style={{ gap: 12 }}>
                <span className={classePonto(comp.status)} aria-hidden="true" />
                <b>{comp.nome}</b>
              </div>
              <div className="row" style={{ gap: 20 }}>
                <span className="muted">{comp.detalhe}</span>
                <span className={classePill(comp.status)}>{comp.rotulo}</span>
              </div>
            </div>
          ))}

          <div className="card card-w col">
            <h3 className="h4">Incidentes recentes</h3>
            {relatorio.incidentes.length > 0 ? (
              relatorio.incidentes.map((inc, idx) => (
                <div
                  key={inc.titulo}
                  className="kv"
                  style={idx === relatorio.incidentes.length - 1 ? { border: 0 } : undefined}
                >
                  <span>{inc.titulo}</span>
                  <span className={classePill(inc.status)}>{inc.rotulo}</span>
                </div>
              ))
            ) : (
              <div className="kv" style={{ border: 0 }}>
                <span>Nenhum incidente ativo nos últimos 30 dias</span>
                <span className="muted">Verificado agora</span>
              </div>
            )}
          </div>

          <div className="row" style={{ justifyContent: 'space-between' }}>
            <a className="btn btn-p" href={linksEmpresas.vendas}>
              Assinar avisos por e-mail
            </a>
            <span className="small muted">Última verificação: {relatorio.verificadoEm}</span>
          </div>
        </div>
      </section>
    </PaginaEmpresas>
  );
}
