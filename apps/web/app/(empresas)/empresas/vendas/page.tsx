import { urlSite } from '@provotica/shared';
import type { Metadata } from 'next';
import React from 'react';
import { Tick } from '../../../_identidade/icones';
import { linksEmpresas } from '../../_site/links';
import { PaginaEmpresas } from '../../_site/moldura';
import { FormularioVendas } from './formulario-vendas';

export const metadata: Metadata = {
  title: 'Provótica — Falar com vendas',
  description:
    'Conte o tamanho do catálogo e a plataforma do seu site. Respondemos com um plano de implantação e valores.',
};

export default function EmpresasVendasPage() {
  return (
    <PaginaEmpresas ativo={linksEmpresas.vendas}>
      <section className="sec-s" style={{ padding: '72px 0' }}>
        <div className="wrap" style={{ display: 'flex', flexWrap: 'wrap', gap: 56, alignItems: 'flex-start' }}>
          <div className="col" style={{ flex: '1 1 380px', gap: 20 }}>
            <span className="eyebrow">Falar com vendas</span>
            <h1 className="h1" style={{ fontSize: 52, lineHeight: '52px' }}>
              Vamos montar a proposta da sua rede
            </h1>
            <p className="lead">
              Conte o tamanho do catálogo e a plataforma do seu site. Respondemos com um plano de implantação e
              valores.
            </p>
            <Tick
              itens={[
                'Retorno da nossa equipe comercial por e-mail',
                'Teste no sandbox antes de contratar',
                'DPA disponível para o seu jurídico',
              ]}
            />
          </div>
          <FormularioVendas linkPrivacidade={urlSite('/privacidade')} />
        </div>
      </section>
    </PaginaEmpresas>
  );
}
