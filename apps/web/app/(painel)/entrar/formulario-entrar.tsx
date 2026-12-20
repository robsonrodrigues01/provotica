'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { caminhoSeguroDoPainel } from '@provotica/shared';
import { authClient } from '@/lib/auth/client';

export function FormularioEntrar() {
  const router = useRouter();
  const params = useSearchParams();
  const senhaRedefinida = params.get('senha') === 'redefinida';
  const destino = params.get('proximo');
  const proximo = destino === '/console' ? '/console' : caminhoSeguroDoPainel(destino);

  const [email, setEmail] = useState(params.get('email') ?? '');
  const [senha, setSenha] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');

  const googleHabilitado = process.env.NEXT_PUBLIC_GOOGLE_ENABLED === 'true';

  const handleEntrar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro('');
    setCarregando(true);

    try {
      const res = await authClient.signIn.email({
        email,
        password: senha,
      });

      if (res.error) {
        setErro(res.error.message || 'E-mail ou senha incorretos.');
        setCarregando(false);
        return;
      }

      router.push(proximo);
    } catch {
      setErro('Falha na autenticação. Verifique suas credenciais.');
      setCarregando(false);
    }
  };

  const handleGoogleLogin = async () => {
    try {
      await authClient.signIn.social({
        provider: 'google',
        callbackURL: proximo,
      });
    } catch {
      setErro('Falha ao iniciar autenticação com o Google.');
    }
  };

  return (
    <form className="form" aria-labelledby="titulo-entrar" onSubmit={handleEntrar}>
      <div className="col-s">
        <h1 className="h2" id="titulo-entrar">
          Entrar
        </h1>
        <p className="muted">{proximo === '/console' ? 'Acesse o console da sua empresa.' : 'Acesse o painel da sua ótica.'}</p>
      </div>

      {senhaRedefinida ? (
        <div role="status" className="alerta alerta-ok">
          Senha nova salva. Entre com ela.
        </div>
      ) : null}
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

      <div className="field">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <label className="lbl" htmlFor="senha">
            Senha
          </label>
          <Link
            href={email ? `/esqueci-senha?email=${encodeURIComponent(email)}` : '/esqueci-senha'}
            className="link-a"
            style={{ fontSize: 14, minHeight: 44, display: 'inline-flex', alignItems: 'center' }}
          >
            Esqueci a senha
          </Link>
        </div>
        <input
          className="inp-real"
          id="senha"
          type="password"
          autoComplete="current-password"
          required
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
        />
      </div>

      <button type="submit" disabled={carregando} className="btn btn-p btn-lg btn-block">
        {carregando ? 'Entrando...' : 'Entrar'}
      </button>

      {googleHabilitado ? (
        <button type="button" onClick={handleGoogleLogin} className="btn btn-o btn-block">
          Entrar com Google
        </button>
      ) : null}

      <hr className="divider" />
      <p className="center muted">
        Ainda não tem loja?{' '}
        <Link href="/cadastro" className="link-a">
          Criar minha loja
        </Link>
      </p>
    </form>
  );
}
