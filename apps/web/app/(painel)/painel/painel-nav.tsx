'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const ICONES: Record<string, React.ReactNode> = {
  inicio: <path d="M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z" />,
  armacoes: (
    <>
      <circle cx="6.5" cy="14" r="3.5" />
      <circle cx="17.5" cy="14" r="3.5" />
      <path d="M10 14h4M3 14l2-7M21 14l-2-7" />
    </>
  ),
  creditos: <path d="M12 2l9 5v10l-9 5-9-5V7zM12 22V12M3 7l9 5 9-5" />,
  indicadores: <path d="M4 20V10M10 20V4M16 20v-8M22 20H2" />,
  plano: (
    <>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M2 10h20" />
    </>
  ),
  lojas: (
    <path d="M3 9l1.5-5h15L21 9M3 9a3 3 0 006 0 3 3 0 006 0 3 3 0 006 0M5 21V12M19 21V12M3 21h18" />
  ),
  endereco: <path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" />,
  configuracoes: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" />
    </>
  ),
};

interface ItemNav {
  chave: string;
  rotulo: string;
  curto: string;
  href: string;
  ativo: (p: string) => boolean;
}

const LOJA: ItemNav[] = [
  { chave: 'inicio', rotulo: 'Início', curto: 'Início', href: '/painel', ativo: (p) => p === '/painel' },
  { chave: 'armacoes', rotulo: 'Armações', curto: 'Armações', href: '/painel/armacoes', ativo: (p) => p.startsWith('/painel/armacoes') || p.startsWith('/painel/produtos') },
  { chave: 'creditos', rotulo: 'Créditos de 3D', curto: 'Créditos', href: '/painel/creditos', ativo: (p) => p.startsWith('/painel/creditos') },
  { chave: 'indicadores', rotulo: 'Indicadores', curto: 'Indicadores', href: '/painel/indicadores', ativo: (p) => p.startsWith('/painel/indicadores') },
];

const CONTA: ItemNav[] = [
  { chave: 'plano', rotulo: 'Plano e cobrança', curto: 'Conta', href: '/painel/plano-e-cobranca', ativo: (p) => p.startsWith('/painel/plano-e-cobranca') || p.startsWith('/painel/contratar') },
  { chave: 'lojas', rotulo: 'Minhas lojas', curto: 'Lojas', href: '/painel/lojas', ativo: (p) => p.startsWith('/painel/lojas') },
  { chave: 'endereco', rotulo: 'Endereço da loja', curto: 'Endereço', href: '/painel/endereco', ativo: (p) => p.startsWith('/painel/endereco') },
  { chave: 'configuracoes', rotulo: 'Configurações', curto: 'Ajustes', href: '/painel/configuracoes', ativo: (p) => p.startsWith('/painel/configuracoes') },
];

function Icone({ chave }: { chave: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {ICONES[chave]}
    </svg>
  );
}

export function PainelNav({ mostrarCreditos = true }: { mostrarCreditos?: boolean }) {
  const pathname = usePathname() || '';
  const item = (i: ItemNav) => {
    const ativo = i.ativo(pathname);
    return (
      <Link key={i.href} href={i.href} className={`pn-item${ativo ? ' on' : ''}`} aria-current={ativo ? 'page' : undefined}>
        <Icone chave={i.chave} />
        {i.rotulo}
      </Link>
    );
  };

  return (
    <nav aria-label="Navegação do Painel">
      {LOJA.filter((i) => mostrarCreditos || i.chave !== 'creditos').map(item)}
      <div className="pn-grupo">Conta</div>
      {CONTA.map(item)}
    </nav>
  );
}

export function PainelAbas({ mostrarCreditos = true }: { mostrarCreditos?: boolean }) {
  const pathname = usePathname() || '';
  return (
    <nav className="pn-abas" aria-label="Navegação do Painel no celular">
      {[...LOJA, CONTA[0]].filter((i) => mostrarCreditos || i.chave !== 'creditos').map((i) => {
        const ativo = i.ativo(pathname);
        return (
          <Link key={i.href} href={i.href} className={ativo ? 'on' : undefined} aria-current={ativo ? 'page' : undefined}>
            <Icone chave={i.chave} />
            {i.curto}
          </Link>
        );
      })}
    </nav>
  );
}

export function PainelMenuMovel({ children }: { children?: React.ReactNode }) {
  const pathname = usePathname() || '';
  return (
    <details className="pn-menu-m">
      <summary aria-label="Abrir menu da conta">Menu</summary>
      <nav aria-label="Conta">
        {CONTA.map((i) => (
          <Link key={i.href} href={i.href} className={`pn-item${i.ativo(pathname) ? ' on' : ''}`}>
            <Icone chave={i.chave} />
            {i.rotulo}
          </Link>
        ))}
        {children ? <div style={{ padding: 8 }}>{children}</div> : null}
      </nav>
    </details>
  );
}
