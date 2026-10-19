'use client';

import React, { useState, useRef, useEffect } from 'react';
import { LAYOUTS_VISUAIS, corTextoSobre, type LayoutId } from '@provotica/themes';
import type { LayoutLoja } from '@provotica/shared';

import '@provotica/themes/catalogo-base.css';
import '@provotica/themes/layouts/classico.css';
import '@provotica/themes/layouts/moderno.css';
import '@provotica/themes/layouts/minimalista.css';
import '@provotica/themes/layouts/lista.css';
import '@provotica/themes/layouts/vitrine.css';
import '@provotica/themes/layouts/escuro.css';
import '@provotica/themes/layouts/revista.css';
import '@provotica/themes/layouts/compacto.css';
import '@provotica/themes/layouts/galeria.css';
import '@provotica/themes/layouts/faixa.css';
import './seletor-layout.css';

export interface SeletorLayoutProps {
  layout: LayoutLoja;
  onChange: (layout: LayoutLoja) => void;
  corPrincipal: string;
  urlLogo?: string | null;
  nomeLoja?: string;
  erro?: string;
}

const PRODUTOS_EXEMPLO = [
  { id: 'ex-1', marca: 'Provótica', nome: 'Armação Aviador' },
  { id: 'ex-2', marca: 'Provótica', nome: 'Armação Redonda' },
  { id: 'ex-3', marca: 'Provótica', nome: 'Armação Quadrada' },
  { id: 'ex-4', marca: 'Provótica', nome: 'Armação Gatinho' },
];

const SVG_OCULOS =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" width="100%" height="100%" fill="none">' +
      '<rect width="320" height="200" fill="#F0F2F7"/>' +
      '<circle cx="105" cy="100" r="38" stroke="#4B5563" stroke-width="6"/>' +
      '<circle cx="215" cy="100" r="38" stroke="#4B5563" stroke-width="6"/>' +
      '<path d="M143 96h34" stroke="#4B5563" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M67 96H40M253 96h27" stroke="#4B5563" stroke-width="5" stroke-linecap="round"/>' +
      '</svg>'
  );

interface MiniCatalogoProps {
  layoutId: LayoutId;
  cor: string;
  logo?: string | null;
  lojaNome: string;
}

function MiniCatalogo({ layoutId, cor, logo, lojaNome }: MiniCatalogoProps) {
  const corValida = /^#[0-9A-Fa-f]{6}$/.test(cor.trim()) ? cor.trim() : '#002BFD';
  const corTexto = corTextoSobre(corValida);

  return (
    <div
      className="cat"
      data-layout={layoutId}
      style={
        {
          '--loja-cor': corValida,
          '--loja-cor-texto': corTexto,
        } as React.CSSProperties
      }
    >
      <header className="cat-cabecalho">
        {logo ? (
          <img src={logo} alt={`Logotipo da ${lojaNome}`} className="cat-logo" />
        ) : (
          <span className="cat-nome">{lojaNome}</span>
        )}
        <div className="cat-acoes">
          <span className="cat-cabecalho-contagem">4 armações</span>
        </div>
      </header>

      <ul className="cat-grade">
        {PRODUTOS_EXEMPLO.map((prod) => (
          <li key={prod.id} className="cat-item">
            <article className="cat-card">
              <div className="cat-card-midia">
                <div className="cat-card-link">
                  <img
                    src={SVG_OCULOS}
                    alt={prod.nome}
                    className="cat-card-img"
                    width={400}
                    height={300}
                    loading="lazy"
                  />
                </div>
              </div>
              <div className="cat-card-corpo">
                <span className="cat-card-marca">{prod.marca}</span>
                <h2 className="cat-card-nome">{prod.nome}</h2>
                <div className="cat-card-preco">
                  <span className="cat-preco-consulte">Consulte no WhatsApp</span>
                </div>
              </div>
            </article>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SeletorLayout({
  layout,
  onChange,
  corPrincipal,
  urlLogo,
  nomeLoja = 'Ótica',
  erro,
}: SeletorLayoutProps) {
  const [modalLayout, setModalLayout] = useState<LayoutId | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const opcoesRef = useRef<(HTMLDivElement | null)[]>([]);

  const indiceAtual = Math.max(
    0,
    LAYOUTS_VISUAIS.findIndex((item) => item.id === layout)
  );

  useEffect(() => {
    if (modalLayout && dialogRef.current) {
      if (!dialogRef.current.open) {
        dialogRef.current.showModal();
      }
    }
  }, [modalLayout]);

  const fecharModal = () => {
    if (dialogRef.current?.open) {
      dialogRef.current.close();
    }
    setModalLayout(null);
  };

  const mudarIndice = (novoIndice: number) => {
    const layoutEscolhido = LAYOUTS_VISUAIS[novoIndice];
    if (layoutEscolhido) {
      onChange(layoutEscolhido.id as LayoutLoja);
      const elemento = opcoesRef.current[novoIndice];
      elemento?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      const prox = (index + 1) % LAYOUTS_VISUAIS.length;
      mudarIndice(prox);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const ant = (index - 1 + LAYOUTS_VISUAIS.length) % LAYOUTS_VISUAIS.length;
      mudarIndice(ant);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      mudarIndice(index);
    }
  };

  return (
    <div className="seletor-layout-container">
      <div
        role="radiogroup"
        aria-label="Layout do catálogo"
        className="seletor-layout-grade"
      >
        {LAYOUTS_VISUAIS.map((item, index) => {
          const selecionado = item.id === layout;

          return (
            <div
              key={item.id}
              ref={(el) => {
                opcoesRef.current[index] = el;
              }}
              role="radio"
              aria-checked={selecionado}
              tabIndex={selecionado ? 0 : -1}
              onClick={() => onChange(item.id as LayoutLoja)}
              onKeyDown={(e) => handleKeyDown(e, index)}
              className="seletor-layout-opcao"
              data-layout-id={item.id}
            >
              <div>
                <div className="seletor-layout-cabecalho">
                  <h3 className="seletor-layout-nome">{item.nome}</h3>
                  {selecionado && (
                    <span className="seletor-layout-badge-ativo">Ativo</span>
                  )}
                </div>
                <p className="seletor-layout-descricao">{item.descricao}</p>
              </div>

              {/* Prévia viva reduzida */}
              <div className="seletor-layout-preview-frame" aria-hidden="true">
                <div className="seletor-layout-preview-inner">
                  <MiniCatalogo
                    layoutId={item.id}
                    cor={corPrincipal}
                    logo={urlLogo}
                    lojaNome={nomeLoja}
                  />
                </div>
              </div>

              {/* Botão para ver em tela cheia / celular */}
              <button
                type="button"
                className="seletor-layout-btn-expandir"
                onClick={(e) => {
                  e.stopPropagation();
                  setModalLayout(item.id);
                }}
                aria-label={`Ver prévia em tela cheia do layout ${item.nome}`}
              >
                Ver em tela cheia
              </button>
            </div>
          );
        })}
      </div>

      {erro && (
        <p className="text-error" style={{ fontSize: '0.875rem', margin: 0 }}>
          {erro}
        </p>
      )}

      {/* Diálogo acessível em tela cheia */}
      <dialog
        ref={dialogRef}
        className="seletor-layout-dialog"
        onClose={fecharModal}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            fecharModal();
          }
        }}
        aria-labelledby="dialog-preview-titulo"
      >
        {modalLayout && (
          <div className="seletor-layout-dialog-conteudo">
            <header className="seletor-layout-dialog-topo">
              <div>
                <h3
                  id="dialog-preview-titulo"
                  style={{ margin: 0, fontSize: '1.125rem', fontWeight: 700 }}
                >
                  Prévia: {LAYOUTS_VISUAIS.find((l) => l.id === modalLayout)?.nome}
                </h3>
                <p
                  className="text-muted"
                  style={{ margin: '4px 0 0 0', fontSize: '0.8125rem' }}
                >
                  Visualização em 390 px de largura (celular)
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={fecharModal}
                style={{ minHeight: 36, padding: '4px 12px', fontSize: '0.875rem' }}
              >
                Fechar
              </button>
            </header>

            <div className="seletor-layout-dialog-viewport">
              <MiniCatalogo
                layoutId={modalLayout}
                cor={corPrincipal}
                logo={urlLogo}
                lojaNome={nomeLoja}
              />
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
