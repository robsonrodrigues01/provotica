'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import type { ArmacaoItem } from '../../../provador/provador-tela-cheia';

const ProvadorTelaCheia = dynamic(
  () =>
    import('../../../provador/provador-tela-cheia').then(
      (m) => m.ProvadorTelaCheia
    ),
  { ssr: false }
);

export interface VerEmVoceProps {
  armacoes: ArmacaoItem[];
  armacaoInicialId: string;
  className?: string;
}

export function VerEmVoce({
  armacoes,
  armacaoInicialId,
  className = '',
}: VerEmVoceProps) {
  const [aberto, setAberto] = useState(false);

  return (
    <>
      <button
        type="button"
        className={`prod-ver-em-voce ${className}`.trim()}
        onClick={() => setAberto(true)}
        aria-haspopup="dialog"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
        <span>Ver em você</span>
      </button>

      {aberto && (
        <ProvadorTelaCheia
          armacoes={armacoes}
          armacaoInicialId={armacaoInicialId}
          aoFechar={() => setAberto(false)}
        />
      )}
    </>
  );
}
