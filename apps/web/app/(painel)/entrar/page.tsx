'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { authClient } from '@/lib/auth-client';

export default function EntrarPage() {
  const router = useRouter();

  const [email, setEmail] = useState('');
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

      router.push('/painel');
    } catch {
      setErro('Falha na autenticação. Verifique suas credenciais.');
      setCarregando(false);
    }
  };

  const handleGoogleLogin = async () => {
    try {
      await authClient.signIn.social({
        provider: 'google',
        callbackURL: '/painel',
      });
    } catch {
      setErro('Falha ao iniciar autenticação com o Google.');
    }
  };

  return (
    <div className="page-container" style={{ maxWidth: 440 }}>
      <header className="page-header">
        <h1>Entrar no Painel</h1>
        <p className="text-muted">
          Gerencie seu catálogo, estoque e armações
        </p>
      </header>

      {erro && (
        <div role="alert" className="alert-error">
          {erro}
        </div>
      )}

      <div className="card">
        <form onSubmit={handleEntrar} className="form-stack">
          <div className="form-group">
            <label htmlFor="email">E-mail</label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seu-email@otica.com.br"
            />
          </div>

          <div className="form-group">
            <label htmlFor="senha">Senha</label>
            <input
              id="senha"
              type="password"
              required
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              placeholder="Sua senha"
            />
          </div>

          <button
            type="submit"
            disabled={carregando}
            className="btn btn-primary btn-block"
            style={{ marginTop: 8 }}
          >
            {carregando ? 'Entrando...' : 'Entrar'}
          </button>
        </form>

        {googleHabilitado && (
          <div style={{ marginTop: 20 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                margin: '16px 0',
                color: 'var(--muted)',
              }}
            >
              <div style={{ flex: 1, height: 1, backgroundColor: 'var(--border)' }} />
              <span style={{ padding: '0 12px', fontSize: '0.85rem' }}>ou</span>
              <div style={{ flex: 1, height: 1, backgroundColor: 'var(--border)' }} />
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              className="btn btn-secondary btn-block"
            >
              Entrar com Google
            </button>
          </div>
        )}

        <div
          className="text-muted"
          style={{ marginTop: 24, textAlign: 'center', fontSize: '0.9375rem' }}
        >
          Não possui uma conta?{' '}
          <Link href="/cadastro" style={{ fontWeight: 600 }}>
            Cadastre-se
          </Link>
        </div>
      </div>
    </div>
  );
}
