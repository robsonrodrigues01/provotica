'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { authClient } from '@/lib/auth/client';

export function FormularioVerificar() {
  const router = useRouter();
  const params = useSearchParams();

  const [email, setEmail] = useState(params.get('email') ?? '');
  const [codigoEnviado, setCodigoEnviado] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  const enviarCodigo = async () => {
    setErro('');
    setAviso('');
    setCarregando(true);
    try {
      const res = await authClient.emailOtp.sendVerificationOtp({ email, type: 'email-verification' });
      if (res.error) {
        setErro(res.error.message || 'Não foi possível enviar o código.');
        return;
      }
      setCodigoEnviado(true);
      setAviso('Código enviado.');
    } catch {
      setErro('Erro de conexão. Tente de novo em instantes.');
    } finally {
      setCarregando(false);
    }
  };

  const confirmar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codigoEnviado) {
      await enviarCodigo();
      return;
    }
    setErro('');
    setCarregando(true);
    try {
      const res = await authClient.emailOtp.verifyEmail({ email, otp: codigo });
      if (res.error) {
        setErro(res.error.message || 'Código inválido ou vencido.');
        setCarregando(false);
        return;
      }
      // Destino fixo: nunca um endereço vindo da URL.
      router.push(params.get('origem') === 'onboarding' ? '/painel/onboarding' : '/painel');
    } catch {
      setErro('Erro de conexão. Tente de novo em instantes.');
      setCarregando(false);
    }
  };

  return (
    <form className="form" aria-labelledby="titulo-verificar" onSubmit={confirmar}>
      <span
        aria-hidden="true"
        style={{
          width: 64,
          height: 64,
          borderRadius: '50%',
          background: 'var(--lime)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--ink)',
        }}
      >
        <svg className="ic" style={{ width: 30, height: 30 }}>
          <use href="#i-mail" />
        </svg>
      </span>
      <div className="col-s">
        <h1 className="h2" id="titulo-verificar">
          Verifique seu e-mail
        </h1>
        <p className="muted">
          {codigoEnviado ? (
            <>
              Enviamos um código de 6 dígitos para <strong style={{ color: 'var(--ink)' }}>{email}</strong>.
            </>
          ) : (
            'Vamos enviar um código de 6 dígitos para o e-mail da sua conta.'
          )}
        </p>
      </div>
      {erro ? (
        <div role="alert" className="alerta alerta-erro">
          {erro}
        </div>
      ) : null}
      {aviso && !erro ? (
        <div role="status" className="alerta alerta-ok">
          {aviso}
        </div>
      ) : null}
      {!codigoEnviado ? (
        <div className="field">
          <label className="lbl" htmlFor="email">
            E-mail
          </label>
          <input
            className="inp-real"
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
      ) : (
        <div className="field">
          <label className="lbl" htmlFor="codigo">
            Código
          </label>
          <input
            className="inp-real"
            id="codigo"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            maxLength={6}
            value={codigo}
            onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))}
            style={{ letterSpacing: '0.4em', fontSize: 22, fontWeight: 700 }}
          />
        </div>
      )}
      <button type="submit" disabled={carregando} className="btn btn-p btn-lg btn-block">
        {carregando ? 'Aguarde...' : codigoEnviado ? 'Confirmar e-mail' : 'Enviar código'}
      </button>
      {codigoEnviado ? (
        <p className="center muted">
          Não chegou?{' '}
          <button type="button" className="link-a" style={{ background: 'none', border: 0, padding: 0, font: 'inherit', cursor: 'pointer' }} onClick={enviarCodigo}>
            Enviar de novo
          </button>{' '}
          ou{' '}
          <button type="button" className="link-a" style={{ background: 'none', border: 0, padding: 0, font: 'inherit', cursor: 'pointer' }} onClick={() => setCodigoEnviado(false)}>
            trocar o e-mail
          </button>
        </p>
      ) : (
        <p className="center">
          <Link href="/entrar" className="link-a" style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>
            Voltar para Entrar
          </Link>
        </p>
      )}
    </form>
  );
}
