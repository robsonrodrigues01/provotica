import React from 'react';

export interface SeloTresDProps {
  className?: string;
}

export function SeloTresD({ className }: SeloTresDProps) {
  return (
    <span
      className={['cat-selo', 'cat-selo-3d', className].filter(Boolean).join(' ')}
      aria-label="Prova virtual disponível"
    >
      Prove em você
    </span>
  );
}

export const Selo3D = SeloTresD;
