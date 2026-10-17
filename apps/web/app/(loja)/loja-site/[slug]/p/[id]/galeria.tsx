'use client';

import React, { useState } from 'react';

export interface ItemFotoGaleria {
  id: string;
  url: string;
  rotulo: string;
}

interface GaleriaProps {
  fotos: ItemFotoGaleria[];
  altModelo: string;
  className?: string;
}

export function Galeria({ fotos, altModelo, className }: GaleriaProps) {
  const [indiceAtivo, setIndiceAtivo] = useState(0);

  const total = fotos.length;
  if (total === 0) {
    return null;
  }

  const indice = Math.min(indiceAtivo, total - 1);
  const fotoAtual = fotos[indice];

  const anterior = () => {
    if (total <= 1) return;
    setIndiceAtivo((atual) => (atual - 1 + total) % total);
  };

  const proximo = () => {
    if (total <= 1) return;
    setIndiceAtivo((atual) => (atual + 1) % total);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      anterior();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      proximo();
    }
  };

  return (
    <div
      className={['prod-galeria', className].filter(Boolean).join(' ')}
      onKeyDown={handleKeyDown}
      tabIndex={0}
      role="region"
      aria-label="Galeria de fotos do produto"
      style={{ outline: 'none' }}
    >
      <div className="prod-galeria-principal">
        <img
          src={fotoAtual.url}
          alt={`${altModelo} - ${fotoAtual.rotulo}`}
        />
      </div>

      {total > 1 && (
        <div
          className="prod-galeria-miniaturas"
          role="tablist"
          aria-label="Miniaturas de fotos"
        >
          {fotos.map((foto, idx) => {
            const ativo = idx === indice;
            return (
              <button
                key={foto.id}
                type="button"
                className="prod-miniatura"
                aria-current={ativo ? 'true' : 'false'}
                aria-label={foto.rotulo}
                onClick={() => setIndiceAtivo(idx)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    anterior();
                  } else if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    proximo();
                  }
                }}
              >
                <img src={foto.url} alt="" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
