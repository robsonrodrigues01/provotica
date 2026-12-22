'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { caminhoSeguroAposLogin } from '@provotica/shared';
import { authClient } from '@/lib/auth/client';

function IconeProvedor({ id }: { id: 'google' | 'apple' }) {
  if (id === 'google') {
    return (
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
        <path
          fill="#4285F4"
          d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82Z"
        />
        <path
          fill="#34A853"
          d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24Z"
        />
        <path
          fill="#FBBC05"
          d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09Z"
        />
        <path
          fill="#EA4335"
          d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96Z"
        />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
    </svg>
  );
}

export function FormularioEntrar() {
  const router = useRouter();
  const params = useSearchParams();
  const senhaRedefinida = params.get('senha') === 'redefinida';
  const destino = params.get('proximo');
  const proximo = caminhoSeguroAposLogin(destino);

  const [email, setEmail] = useState(params.get('email') ?? '');
  const [senhaVisivel, setSenhaVisivel] = useState(false);
  const [senha, setSenha] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');

  const provedores = [
    { id: 'google', nome: 'Google', ativo: process.env.NEXT_PUBLIC_GOOGLE_ENABLED === 'true' },
    { id: 'apple', nome: 'Apple', ativo: process.env.NEXT_PUBLIC_APPLE_ENABLED === 'true' },
  ] as const;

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

  const entrarCom = async (provider: 'google' | 'apple') => {
    setErro('');
    setCarregando(true);
    try {
      const { error } = await authClient.signIn.social({ provider, callbackURL: proximo });
      if (!error) return;
    } catch {
      // A rede também pode falhar antes de o Neon responder.
    }
    setErro('Não foi possível iniciar o login. Tente novamente.');
    setCarregando(false);
  };

  return (
    <form className="form" aria-labelledby="titulo-entrar" onSubmit={handleEntrar}>
      <div className="col-s">
        <h1 className="h2" id="titulo-entrar">
          Entrar
        </h1>
        <p className="muted">{proximo.startsWith('/console') ? 'Acesse o console da sua empresa.' : 'Acesse o painel da sua ótica.'}</p>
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
        <div style={{ position: 'relative' }}>
          <input
            className="inp-real"
            style={{ paddingRight: 52 }}
            id="senha"
            type={senhaVisivel ? 'text' : 'password'}
            autoComplete="current-password"
            required
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
          />
          <button
            type="button"
            aria-label={senhaVisivel ? 'Ocultar senha' : 'Mostrar senha'}
            aria-controls="senha"
            onClick={() => setSenhaVisivel((visivel) => !visivel)}
            style={{
              position: 'absolute', right: 2, top: 2, bottom: 2, width: 44,
              display: 'grid', placeItems: 'center', background: 'transparent',
              border: 0, borderRadius: 6, color: 'var(--ink)', cursor: 'pointer',
            }}
          >
            <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
              <circle cx="12" cy="12" r="3" />
              {senhaVisivel && <path d="M3 3l18 18" />}
            </svg>
          </button>
        </div>
      </div>

      <button type="submit" disabled={carregando} className="btn btn-p btn-lg btn-block">
        {carregando ? 'Entrando...' : 'Entrar'}
      </button>

      {provedores.filter(({ ativo }) => ativo).map(({ id, nome }) => (
        <button key={id} type="button" disabled={carregando} onClick={() => entrarCom(id)} className="btn btn-o btn-block">
          <IconeProvedor id={id} />
          Entrar com {nome}
        </button>
      ))}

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
