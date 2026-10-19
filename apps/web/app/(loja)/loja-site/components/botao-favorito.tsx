'use client';

import React from 'react';
import { useFavoritos } from '@/lib/favoritos';
import { registrar } from '@/lib/rastreador';

interface BotaoFavoritoProps {
  slug: string;
  produtoId: string;
  className?: string;
  ariaLabel?: string;
}

export function BotaoFavorito({
  slug,
  produtoId,
  className,
  ariaLabel,
}: BotaoFavoritoProps) {
  const { ehFavorito, alternarFavorito } = useFavoritos(slug);
  const ativo = ehFavorito(produtoId);

  const rotulo =
    ariaLabel ?? (ativo ? 'Remover dos favoritos' : 'Adicionar aos favoritos');

  return (
    <button
      type="button"
      className={['cat-fav', className].filter(Boolean).join(' ')}
      aria-pressed={ativo}
      aria-label={rotulo}
      title={rotulo}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!ativo) {
          registrar('favorito', { produtoId });
        }
        alternarFavorito(produtoId);
      }}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill={ativo ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
      </svg>
    </button>
  );
}
