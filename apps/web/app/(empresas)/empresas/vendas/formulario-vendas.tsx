'use client';

import React, { useRef, useState } from 'react';

const PLATAFORMAS = ['Shopify', 'VTEX', 'Nuvemshop', 'WooCommerce', 'Tray', 'Outra'];

export function FormularioVendas({ linkPrivacidade }: { linkPrivacidade: string }) {
  const pendente = useRef(false);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; erro: boolean }>();

  async function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (pendente.current) return;
    const formulario = evento.currentTarget;
    const formData = new FormData(formulario);

    const payload = {
      nome: String(formData.get('nome') ?? ''),
      email: String(formData.get('email') ?? ''),
      empresa: String(formData.get('empresa') ?? ''),
      cargo: String(formData.get('cargo') ?? ''),
      volumeSkus: String(formData.get('volumeSkus') ?? ''),
      numeroLojas: String(formData.get('numeroLojas') ?? ''),
      plataforma: String(formData.get('plataforma') ?? ''),
      objetivo: String(formData.get('objetivo') ?? ''),
      consentimento: formData.get('consentimento') === 'on',
    };

    pendente.current = true;
    setEnviando(true);
    setAviso(undefined);

    try {
      const resposta = await fetch('/api/empresas/vendas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const dados = (await resposta.json().catch(() => ({}))) as { mensagem?: string };
      setAviso({
        texto:
          dados.mensagem ||
          (resposta.ok
            ? 'Recebemos seu pedido. Nossa equipe comercial entrará em contato em breve.'
            : 'Não foi possível enviar seu pedido. Confira os campos e tente novamente.'),
        erro: !resposta.ok,
      });
      if (resposta.ok) {
        formulario.reset();
      }
    } catch {
      setAviso({
        texto: 'Não foi possível enviar seu pedido. Tente novamente.',
        erro: true,
      });
    } finally {
      pendente.current = false;
      setEnviando(false);
    }
  }

  return (
    <form
      className="form"
      style={{ flex: '1 1 480px', maxWidth: 560 }}
      aria-label="Fale com vendas"
      action="/api/empresas/vendas"
      method="post"
      onSubmit={enviar}
    >
      <div className="card card-w col" style={{ gap: 20 }}>
        <div className="grid g2" style={{ gap: 16 }}>
          <div className="field">
            <label className="lbl" htmlFor="ev-nome">
              Nome
            </label>
            <input
              className="inp-real"
              id="ev-nome"
              name="nome"
              maxLength={120}
              placeholder="Maria Souza"
              autoComplete="name"
              required
            />
          </div>
          <div className="field">
            <label className="lbl" htmlFor="ev-email">
              E-mail corporativo
            </label>
            <input
              className="inp-real"
              id="ev-email"
              name="email"
              type="email"
              maxLength={254}
              placeholder="maria@suarede.com.br"
              autoComplete="email"
              required
            />
          </div>
        </div>

        <div className="grid g2" style={{ gap: 16 }}>
          <div className="field">
            <label className="lbl" htmlFor="ev-empresa">
              Empresa
            </label>
            <input
              className="inp-real"
              id="ev-empresa"
              name="empresa"
              maxLength={160}
              placeholder="Rede Exemplo de Óticas"
              autoComplete="organization"
              required
            />
          </div>
          <div className="field">
            <label className="lbl" htmlFor="ev-cargo">
              Cargo
            </label>
            <input
              className="inp-real"
              id="ev-cargo"
              name="cargo"
              maxLength={120}
              placeholder="Gerente de e-commerce"
              autoComplete="organization-title"
              required
            />
          </div>
        </div>

        <div className="grid g2" style={{ gap: 16 }}>
          <div className="field">
            <label className="lbl" htmlFor="ev-skus">
              Volume de SKUs
            </label>
            <input
              className="inp-real"
              id="ev-skus"
              name="volumeSkus"
              maxLength={80}
              placeholder="Até 500 armações"
              required
            />
            <span className="hint">Quantas armações têm no catálogo online</span>
          </div>
          <div className="field">
            <label className="lbl" htmlFor="ev-lojas">
              Número de lojas
            </label>
            <input
              className="inp-real"
              id="ev-lojas"
              name="numeroLojas"
              maxLength={80}
              placeholder="Até 20 lojas"
              required
            />
          </div>
        </div>

        <div className="field">
          <label className="lbl" htmlFor="ev-plataforma">
            Plataforma do e-commerce
          </label>
          <select className="inp-real" id="ev-plataforma" name="plataforma" defaultValue="Shopify" required>
            {PLATAFORMAS.map((plat) => (
              <option key={plat} value={plat}>
                {plat}
              </option>
            ))}
          </select>
          <span className="hint">Shopify, VTEX, Nuvemshop, WooCommerce, Tray ou outra</span>
        </div>

        <div className="field">
          <label className="lbl" htmlFor="ev-objetivo">
            O que você quer resolver?
          </label>
          <textarea
            className="inp-real"
            id="ev-objetivo"
            name="objetivo"
            maxLength={3000}
            placeholder="Colocar prova virtual nas páginas de produto."
            required
          />
        </div>

        <label className="chk-real" htmlFor="ev-consentimento">
          <input id="ev-consentimento" name="consentimento" type="checkbox" required />
          <span>Concordo em ser contatado sobre a proposta.</span>
        </label>

        <a className="small muted" href={linkPrivacidade}>
          Política de Privacidade
        </a>

        <button className="btn btn-p btn-lg btn-block" type="submit" disabled={enviando}>
          {enviando ? 'Enviando…' : 'Enviar pedido'}
        </button>

        {aviso ? (
          <p className={`alerta ${aviso.erro ? 'alerta-erro' : 'alerta-ok'}`} role={aviso.erro ? 'alert' : 'status'}>
            {aviso.texto}
          </p>
        ) : null}
      </div>
    </form>
  );
}
