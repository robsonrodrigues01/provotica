'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { authClient } from '@/lib/auth/client';

export function FormularioEsqueci() {
  const router = useRouter();
  const params = useSearchParams();

  const [etapa, setEtapa] = useState<'email' | 'codigo'>('email');
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [codigo, setCodigo] = useState('');
  const [senha, setSenha] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');

  const pedirCodigo = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro('');
    setCarregando(true);
    try {
      const res = await authClient.emailOtp.requestPasswordReset({ email });
      if (res.error) {
        setErro(res.error.message || 'Não foi possível enviar o código. Tente de novo.');
        return;
      }
      setEtapa('codigo');
    } catch {
      setErro('Erro de conexão. Tente de novo em instantes.');
    } finally {
      setCarregando(false);
    }
  };

  const salvarSenha = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro('');
    setCarregando(true);
    try {
      const res = await authClient.emailOtp.resetPassword({ email, otp: codigo, password: senha });
      if (res.error) {
        setErro(res.error.message || 'Código inválido ou vencido.');
        setCarregando(false);
        return;
      }
      router.push(`/entrar?senha=redefinida&email=${encodeURIComponent(email)}`);
    } catch {
      setErro('Erro de conexão. Tente de novo em instantes.');
      setCarregando(false);
    }
  };

  if (etapa === 'email') {
    return (
      <form className="form" aria-labelledby="titulo-esqueci" onSubmit={pedirCodigo}>
        <div className="col-s">
          <h1 className="h2" id="titulo-esqueci">
            Esqueci a senha
          </h1>
          <p className="muted">Digite o e-mail da sua conta. Enviamos um código para criar uma senha nova.</p>
        </div>
        {erro ? (
          <div role="alert" className="alerta alerta-erro">
            {erro}
          </div>
        ) : null}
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
        <button type="submit" disabled={carregando} className="btn btn-p btn-lg btn-block">
          {carregando ? 'Enviando...' : 'Enviar código'}
        </button>
        <p className="center">
          <Link href="/entrar" className="link-a" style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>
            Voltar para Entrar
          </Link>
        </p>
      </form>
    );
  }

  return (
    <form className="form" aria-labelledby="titulo-codigo" onSubmit={salvarSenha}>
      <div className="col-s">
        <h1 className="h2" id="titulo-codigo">
          Crie a senha nova
        </h1>
        <p className="muted">
          Enviamos um código para <strong style={{ color: 'var(--ink)' }}>{email}</strong>.
        </p>
      </div>
      {erro ? (
        <div role="alert" className="alerta alerta-erro">
          {erro}
        </div>
      ) : null}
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
      <div className="field">
        <label className="lbl" htmlFor="senha">
          Senha nova
        </label>
        <input
          className="inp-real"
          id="senha"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          aria-describedby="senha-dica"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
        />
        <span id="senha-dica" className="hint">
          Mínimo de 8 caracteres.
        </span>
      </div>
      <button type="submit" disabled={carregando} className="btn btn-p btn-lg btn-block">
        {carregando ? 'Salvando...' : 'Salvar senha nova'}
      </button>
      <div className="card card-w">
        <p className="small muted">
          Não recebeu? Olhe a caixa de spam. O código vale por tempo limitado.{' '}
          <button type="button" className="link-a" style={{ background: 'none', border: 0, padding: 0, font: 'inherit', cursor: 'pointer' }} onClick={() => setEtapa('email')}>
            Enviar de novo
          </button>
        </p>
      </div>
    </form>
  );
}
