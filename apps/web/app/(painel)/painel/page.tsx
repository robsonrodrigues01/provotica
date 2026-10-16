import React from 'react';
import Link from 'next/link';
import { exigirSessao } from '@/lib/sessao';
import { lojaDoUsuario } from '@provotica/db';
import { BotaoSair } from './botao-sair';

export default async function PainelPage() {
  const sessao = await exigirSessao();
  const loja = await lojaDoUsuario(sessao.usuario.id);

  return (
    <div className="page-container">
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 24,
          borderBottom: '1px solid var(--border)',
          paddingBottom: 16,
          gap: 16,
        }}
      >
        <div>
          <h1 style={{ margin: 0 }}>Painel da Ótica</h1>
          <p className="text-muted" style={{ margin: '4px 0 0 0', fontSize: '0.9375rem' }}>
            Olá, {sessao.usuario.name || sessao.usuario.email}
          </p>
        </div>

        <BotaoSair />
      </header>

      {!loja ? (
        <section className="card" style={{ textAlign: 'center', padding: '36px 20px' }}>
          <h2>Nenhuma ótica cadastrada</h2>
          <p className="text-muted" style={{ marginBottom: 24 }}>
            Esta conta ainda não possui uma ótica vinculada.
          </p>
          <Link href="/cadastro" className="btn btn-primary">
            Cadastrar Ótica
          </Link>
        </section>
      ) : (
        <main className="card form-stack">
          <div>
            <span
              className="text-muted"
              style={{
                fontSize: '0.8125rem',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                fontWeight: 700,
              }}
            >
              Nome da Ótica
            </span>
            <div style={{ fontSize: '1.35rem', fontWeight: 700, marginTop: 4 }}>
              {loja.nome}
            </div>
          </div>

          <div>
            <span
              className="text-muted"
              style={{
                fontSize: '0.8125rem',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                fontWeight: 700,
              }}
            >
              Endereço do Catálogo
            </span>
            <div
              style={{
                marginTop: 4,
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <a
                href={`http://${loja.slug}.localhost:3000`}
                target="_blank"
                rel="noreferrer"
                style={{
                  fontWeight: 600,
                  fontSize: '1.05rem',
                  wordBreak: 'break-all',
                }}
              >
                http://{loja.slug}.localhost:3000
              </a>
              <Link
                href="/painel/endereco"
                className="text-muted"
                style={{ fontSize: '0.875rem' }}
              >
                Trocar endereço
              </Link>
            </div>
          </div>

          <div>
            <span
              className="text-muted"
              style={{
                fontSize: '0.8125rem',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                fontWeight: 700,
              }}
            >
              Plano Atual
            </span>
            <div style={{ fontSize: '1.05rem', fontWeight: 600, marginTop: 4 }}>
              Plano {loja.plano ? loja.plano.charAt(0).toUpperCase() + loja.plano.slice(1) : 'Essencial'}
            </div>
          </div>
        </main>
      )}
    </div>
  );
}
