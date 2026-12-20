'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { GRUPOS_DOCS, buscarDocumentacao } from '@/lib/docs-catalog';

function normalizarCaminhoAtual(pathname: string | null): string {
  if (!pathname || pathname === '/') return '/docs';
  const semBarraFinal = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (semBarraFinal === '/docs' || semBarraFinal.startsWith('/docs/')) {
    return semBarraFinal;
  }
  return `/docs${semBarraFinal}`;
}

export function DocsShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const caminhoAtual = normalizarCaminhoAtual(pathname);
  const [termo, setTermo] = useState('');
  const [buscaAberta, setBuscaAberta] = useState(false);
  const [menuAberto, setMenuAberto] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const resultados = useMemo(() => buscarDocumentacao(termo), [termo]);
  const mostrarResultados = buscaAberta && termo.trim().length > 0;

  return (
    <div className="pv-docs-root">
      <header className="pv-docs-nav">
        <div className="pv-docs-nav-in">
          <Link href="/empresas" className="pv-docs-brand" aria-label="Provótica para empresas">
            <img
              src="/logo-provotica.png"
              alt="Provótica"
              className="pv-docs-logo"
            />
          </Link>
          <span className="pv-docs-pill pv-docs-pill-lime">Docs</span>

          <div className="pv-docs-search-wrap">
            <div className="pv-docs-search-box">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-4-4" />
              </svg>
              <input
                ref={inputRef}
                type="search"
                value={termo}
                onChange={(e) => {
                  setTermo(e.target.value);
                  setBuscaAberta(true);
                }}
                onFocus={() => setBuscaAberta(true)}
                onBlur={() => {
                  setTimeout(() => setBuscaAberta(false), 160);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setBuscaAberta(false);
                    inputRef.current?.blur();
                  }
                }}
                placeholder="Buscar na documentação"
                aria-label="Buscar na documentação"
                className="pv-docs-search-input"
              />
              {termo ? (
                <button
                  type="button"
                  onClick={() => {
                    setTermo('');
                    inputRef.current?.focus();
                  }}
                  aria-label="Limpar busca"
                  className="pv-docs-search-clear"
                >
                  ×
                </button>
              ) : null}
            </div>

            {mostrarResultados ? (
              <div
                className="pv-docs-search-results"
                role="listbox"
                aria-label="Resultados da documentação"
              >
                {resultados.length > 0 ? (
                  resultados.map((item) => (
                    <Link
                      key={item.id}
                      href={item.href}
                      className="pv-docs-search-item"
                      onClick={() => {
                        setBuscaAberta(false);
                        setTermo('');
                      }}
                    >
                      <span className="pv-docs-search-item-head">
                        <span>{item.titulo}</span>
                        <span className="pv-docs-search-item-group">{item.grupo}</span>
                      </span>
                      <span className="pv-docs-search-item-desc">{item.resumo}</span>
                    </Link>
                  ))
                ) : (
                  <div className="pv-docs-search-empty">
                    Nenhum resultado encontrado para &ldquo;{termo}&rdquo;.
                  </div>
                )}
              </div>
            ) : null}
          </div>

          <span className="pv-docs-nav-spacer" />

          <div className="pv-docs-nav-actions">
            <span className="pv-docs-pill pv-docs-pill-v1">v1</span>
            <Link href="/console" className="pv-docs-btn pv-docs-btn-ow">
              Console
            </Link>
            <Link href="/console/chaves" className="pv-docs-btn pv-docs-btn-l">
              Criar chave
            </Link>
            <button
              type="button"
              className="pv-docs-menu-toggle"
              aria-expanded={menuAberto}
              aria-controls="docs-sidebar-nav"
              onClick={() => setMenuAberto((v) => !v)}
            >
              {menuAberto ? 'Fechar menu' : 'Menu'}
            </button>
          </div>
        </div>
      </header>

      <div className="pv-docs-body">
        <aside
          id="docs-sidebar-nav"
          className={`pv-docs-side${menuAberto ? ' aberto' : ''}`}
          aria-label="Navegação da documentação"
        >
          {GRUPOS_DOCS.map((grupo) => (
            <React.Fragment key={grupo.titulo}>
              <div className="pv-docs-side-grp">{grupo.titulo}</div>
              {grupo.itens.map((item) => {
                const ativo = caminhoAtual === item.href;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    className={`pv-docs-side-link${ativo ? ' on' : ''}`}
                    aria-current={ativo ? 'page' : undefined}
                    onClick={() => setMenuAberto(false)}
                  >
                    {item.titulo}
                  </Link>
                );
              })}
            </React.Fragment>
          ))}
        </aside>

        <main className="pv-docs-main">{children}</main>
      </div>
    </div>
  );
}
