import { gerar3dHabilitado } from '@/lib/gerar-3d';
import React from 'react';
import type { Metadata } from 'next';
import { urlCatalogo, urlSite } from '@provotica/shared';
import { MolduraAcesso } from '../../_identidade/moldura-acesso';
import { FormularioCadastro } from './formulario-cadastro';

export const metadata: Metadata = {
  title: 'Criar minha loja',
};

export default function CadastroPage() {
  return (
    <MolduraAcesso
      titulo="Crie a loja da sua ótica."
      texto="Leva poucos minutos. Você escolhe o endereço, cadastra as armações e divulga o link."
      extra={gerar3dHabilitado() ? (
        <div className="callout">
          <span className="pill" style={{ background: 'var(--ink)', color: 'var(--lime)' }}>
            Boas-vindas
          </span>
          <p style={{ flex: '1 1 200px', fontWeight: 600 }}>10 créditos de 3D por loja, válidos por 90 dias.</p>
        </div>
      ) : undefined}
      itens={['Reembolso em até 7 dias', 'Armações ilimitadas no plano Vitrine', 'Provador virtual incluído']}
    >
      <FormularioCadastro exemploEndereco={urlCatalogo('nome-da-loja').replace(/^https?:\/\//, '')} linksLegais={{
        termos: urlSite('/termos'),
        privacidade: urlSite('/privacidade'),
        reembolso: urlSite('/reembolso'),
      }} />
    </MolduraAcesso>
  );
}
