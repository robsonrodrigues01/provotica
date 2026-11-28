'use client';

import React, { useRef, useState } from 'react';
import { links } from '../_site/links';

export function FormularioContato({ habilitado }: { habilitado: boolean }) {
  const pendente = useRef(false);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; erro: boolean }>();

  async function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!habilitado || pendente.current) return;
    const formulario = evento.currentTarget;
    pendente.current = true;
    setEnviando(true);
    setAviso(undefined);
    try {
      const resposta = await fetch('/api/contato', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(formulario))),
      });
      const dados = await resposta.json();
      setAviso({ texto: dados.mensagem, erro: !resposta.ok });
      if (resposta.ok) formulario.reset();
    } catch {
      setAviso({ texto: 'Não foi possível enviar a mensagem. Tente novamente.', erro: true });
    } finally {
      pendente.current = false;
      setEnviando(false);
    }
  }

  return (
    <form
      className="card card-w col"
      style={{ flex: '1 1 420px', gap: 20, padding: 32 }}
      aria-label="Formulário de contato"
      action="/api/contato"
      method="post"
      onSubmit={enviar}
    >
      <h2 className="h3">Envie uma mensagem</h2>
      <div className="grid g2" style={{ gap: 16 }}>
        <div className="field">
          <label className="lbl" htmlFor="ct-nome">Seu nome</label>
          <input className="inp-real" id="ct-nome" name="nome" maxLength={100} autoComplete="name" required />
        </div>
        <div className="field">
          <label className="lbl" htmlFor="ct-otica">Nome da ótica</label>
          <input className="inp-real" id="ct-otica" name="otica" maxLength={120} autoComplete="organization" />
        </div>
      </div>
      <div className="grid g2" style={{ gap: 16 }}>
        <div className="field">
          <label className="lbl" htmlFor="ct-email">E-mail</label>
          <input className="inp-real" id="ct-email" name="email" maxLength={254} type="email" autoComplete="email" required />
        </div>
        <div className="field">
          <label className="lbl" htmlFor="ct-whats">WhatsApp</label>
          <input className="inp-real" id="ct-whats" name="whatsapp" maxLength={30} type="tel" autoComplete="tel" />
        </div>
      </div>
      <div className="field">
        <label className="lbl" htmlFor="ct-lojas">Quantas lojas você tem?</label>
        <input className="inp-real" id="ct-lojas" name="lojas" maxLength={12} inputMode="numeric" />
      </div>
      <div className="field">
        <label className="lbl" htmlFor="ct-msg">Mensagem</label>
        <textarea className="inp-real" id="ct-msg" name="mensagem" maxLength={3000} required />
      </div>
      <button className="btn btn-p btn-lg btn-block" type="submit" disabled={!habilitado || enviando}>
        {enviando ? 'Enviando…' : 'Enviar mensagem'}
      </button>
      {aviso ? <p className="small" role={aviso.erro ? 'alert' : 'status'}>{aviso.texto}</p> : null}
      {!habilitado ? <p className="small muted">O envio pelo formulário ainda não está disponível.</p> : null}
      <p className="small muted">
        Ao enviar, você concorda com a{' '}
        <a href={links.privacidade} style={{ color: 'var(--blue)', fontWeight: 600 }}>
          Política de privacidade
        </a>
        .
      </p>
    </form>
  );
}
