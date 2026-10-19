'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function PainelNav() {
  const pathname = usePathname();

  const isProdutos = pathname === '/painel' || pathname.startsWith('/painel/produtos');
  const isIndicadores = pathname.startsWith('/painel/indicadores');
  const isConfiguracoes = pathname.startsWith('/painel/configuracoes');
  const isEndereco = pathname.startsWith('/painel/endereco');
  const isPlanoECobranca = pathname.startsWith('/painel/plano-e-cobranca');

  const links = [
    { label: 'Produtos', href: '/painel', ativo: isProdutos },
    { label: 'Indicadores', href: '/painel/indicadores', ativo: isIndicadores },
    { label: 'Configurações', href: '/painel/configuracoes', ativo: isConfiguracoes },
    { label: 'Endereço', href: '/painel/endereco', ativo: isEndereco },
    { label: 'Plano e cobrança', href: '/painel/plano-e-cobranca', ativo: isPlanoECobranca },
  ];

  return (
    <nav
      aria-label="Navegação do Painel"
      style={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 6,
        maxWidth: '100%',
      }}
    >
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: 38,
            padding: '6px 12px',
            fontSize: '0.9375rem',
            fontWeight: link.ativo ? 700 : 500,
            textDecoration: 'none',
            color: link.ativo ? 'var(--action)' : 'var(--muted)',
            backgroundColor: link.ativo ? 'var(--surface-subtle)' : 'transparent',
            borderRadius: 'var(--radius-control)',
            border: link.ativo ? '1px solid var(--border)' : '1px solid transparent',
            transition: 'all var(--duration-micro, 120ms) ease',
          }}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
