import React from 'react';
import Link from 'next/link';
import { exigirSessao } from '@/lib/sessao';
import { lojaDoUsuario } from '@provotica/db';
import { BotaoSair } from './botao-sair';
import { BotaoCopiarUrl } from './botao-copiar-url';
import { PainelNav } from './painel-nav';

export default async function PainelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sessao = await exigirSessao();
  const loja = await lojaDoUsuario(sessao.usuario.id);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header
        style={{
          borderBottom: '1px solid var(--border)',
          backgroundColor: 'var(--surface)',
          position: 'sticky',
          top: 0,
          zIndex: 40,
        }}
      >
        <div
          style={{
            maxWidth: 1040,
            margin: '0 auto',
            padding: '12px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          {/* Linha principal: Nome da loja e Ações */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
              <Link
                href="/painel"
                style={{
                  textDecoration: 'none',
                  color: 'var(--text)',
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: 8,
                  minWidth: 0,
                }}
              >
                <span
                  style={{
                    fontFamily: 'Outfit, sans-serif',
                    fontWeight: 700,
                    fontSize: '1.25rem',
                    letterSpacing: '-0.025em',
                    color: 'var(--text)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {loja ? loja.nome : 'Painel'}
                </span>
              </Link>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              {loja && <BotaoCopiarUrl slug={loja.slug} />}
              <BotaoSair />
            </div>
          </div>

          {/* Linha secundária: Navegação */}
          {loja && (
            <div style={{ display: 'flex', alignItems: 'center', overflowX: 'auto', paddingBottom: 2 }}>
              <PainelNav />
            </div>
          )}
        </div>
      </header>

      <main style={{ flex: 1, padding: '24px 16px' }}>
        {children}
      </main>
    </div>
  );
}
