import React from 'react';
import type { Metadata } from 'next';
import { Icone } from '../../_identidade/icones';
import { contatosVendas, links } from '../_site/links';
import { Pagina } from '../_site/moldura';

export const metadata: Metadata = {
  title: 'Contato',
  description: 'Fale com a Provótica sobre o plano Vitrine, várias lojas ou redes de óticas.',
};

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

          <form
            className="card card-w col"
            style={{ flex: '1 1 420px', gap: 20, padding: 32 }}
            aria-label="Formulário de contato"
            action={email ? `mailto:${email}` : undefined}
            method="post"
            encType="text/plain"
          >
            <h2 className="h3">Envie uma mensagem</h2>
            <div className="grid g2" style={{ gap: 16 }}>
              <div className="field">
                <label className="lbl" htmlFor="ct-nome">Seu nome</label>
                <input className="inp-real" id="ct-nome" name="nome" autoComplete="name" required />
              </div>
              <div className="field">
                <label className="lbl" htmlFor="ct-otica">Nome da ótica</label>
                <input className="inp-real" id="ct-otica" name="otica" autoComplete="organization" />
              </div>
            </div>
            <div className="grid g2" style={{ gap: 16 }}>
              <div className="field">
                <label className="lbl" htmlFor="ct-email">E-mail</label>
                <input className="inp-real" id="ct-email" name="email" type="email" autoComplete="email" required />
              </div>
              <div className="field">
                <label className="lbl" htmlFor="ct-whats">WhatsApp</label>
                <input className="inp-real" id="ct-whats" name="whatsapp" type="tel" autoComplete="tel" />
              </div>
            </div>
            <div className="field">
              <label className="lbl" htmlFor="ct-lojas">Quantas lojas você tem?</label>
              <input className="inp-real" id="ct-lojas" name="lojas" inputMode="numeric" />
            </div>
            <div className="field">
              <label className="lbl" htmlFor="ct-msg">Mensagem</label>
              <textarea className="inp-real" id="ct-msg" name="mensagem" required />
            </div>
            <button className="btn btn-p btn-lg btn-block" type="submit" disabled={!email}>
              Enviar mensagem
            </button>
            {!email ? <p className="small muted">O envio pelo formulário ainda não está disponível.</p> : null}
            <p className="small muted">
              Ao enviar, você concorda com a{' '}
              <a href={links.privacidade} style={{ color: 'var(--blue)', fontWeight: 600 }}>
                Política de privacidade
              </a>
              .
            </p>
          </form>
        </div>
      </section>
    </Pagina>
  );
}
