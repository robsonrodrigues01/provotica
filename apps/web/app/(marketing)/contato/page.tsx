import React from 'react';
import type { Metadata } from 'next';
import { Icone } from '../../_identidade/icones';
import { contatosVendas, links } from '../_site/links';
import { Pagina } from '../_site/moldura';
import { configuracaoContato } from '@/lib/contato';
import { FormularioContato } from './formulario-contato';

export const metadata: Metadata = {
  title: 'Contato',
  description: 'Fale com a Provótica sobre o plano Vitrine, várias lojas ou redes de óticas.',
};

export const dynamic = 'force-dynamic';

export default function ContatoPage() {
  const { whatsapp, email, linkWhatsapp } = contatosVendas();

  return (
    <Pagina ativo={links.contato}>
      <section className="sec" style={{ paddingBottom: 72 }}>
        <div className="wrap" style={{ display: 'flex', flexWrap: 'wrap', gap: 56, alignItems: 'flex-start' }}>
          <div className="col" style={{ flex: '1 1 360px', gap: 24 }}>
            <span className="eyebrow">Contato</span>
            <h1 className="h1" style={{ fontSize: 'clamp(40px, 6vw, 52px)', lineHeight: 1 }}>
              Fale com a gente
            </h1>
            <p className="lead">
              Tem mais de uma loja, uma rede de óticas ou dúvida sobre o plano? Conte o que você precisa e respondemos.
            </p>
            {linkWhatsapp ? (
              <a className="btn btn-wa btn-lg" style={{ alignSelf: 'flex-start' }} href={linkWhatsapp} rel="noopener" target="_blank">
                <Icone nome="i-chat" />
                Chamar no WhatsApp
              </a>
            ) : null}
            {email || whatsapp ? (
              <div className="card card-w col-s">
                {email ? (
                  <a className="row" style={{ gap: 10, flexWrap: 'nowrap', minHeight: 44 }} href={`mailto:${email}`}>
                    <Icone nome="i-mail" style={{ color: 'var(--blue)' }} />
                    <span>{email}</span>
                  </a>
                ) : null}
              </div>
            ) : null}
          </div>

          <FormularioContato habilitado={Boolean(configuracaoContato())} />
        </div>
      </section>
    </Pagina>
  );
}
