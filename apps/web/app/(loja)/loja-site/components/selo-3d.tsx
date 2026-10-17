import React from 'react';

export interface SeloTresDProps {
  className?: string;
}

export function SeloTresD({ className }: SeloTresDProps) {
  return (
    <span
      className={['cat-selo', 'cat-selo-3d', className].filter(Boolean).join(' ')}
      aria-label="Modelo 3D interativo disponível"
    >
      3D
    </span>
  );
}

export const Selo3D = SeloTresD;
