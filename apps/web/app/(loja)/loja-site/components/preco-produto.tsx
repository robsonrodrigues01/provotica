import React from 'react';
import type { RotuloPreco } from '@provotica/shared';

export type { RotuloPreco };

export interface PrecoProdutoProps {
  preco: RotuloPreco;
  className?: string;
  mostrarSeloDesconto?: boolean;
}

export function PrecoProduto({
  preco,
  className,
  mostrarSeloDesconto,
}: PrecoProdutoProps) {
  const containerClass = className ?? 'cat-card-preco';
  const exibirSelo =
    mostrarSeloDesconto ?? Boolean(className?.includes('prod-preco'));

  if (preco.tipo === 'consulte') {
    return (
      <div className={containerClass}>
        <span className="cat-preco-consulte">{preco.texto}</span>
      </div>
    );
  }

  return (
    <div className={containerClass}>
      {preco.textoOriginal ? (
        <span className="cat-preco-original">{preco.textoOriginal}</span>
      ) : null}
      <span className="cat-preco-final">{preco.texto}</span>
      {exibirSelo && preco.desconto && preco.desconto > 0 ? (
        <span className="cat-selo cat-selo-desc">-{preco.desconto}%</span>
      ) : null}
    </div>
  );
}
