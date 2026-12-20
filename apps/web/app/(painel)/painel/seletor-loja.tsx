'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';

export interface OpcaoLojaSeletor {
  id: string;
  nome: string;
  slug: string;
}

export function SeletorLoja({
  lojas,
  lojaAtivaId,
}: {
  lojas: OpcaoLojaSeletor[];
  lojaAtivaId: string;
}) {
  const router = useRouter();
  const [trocando, setTrocando] = useState(false);

  if (lojas.length <= 1) {
    return null;
  }

  async function aoTrocar(novoId: string) {
    if (!novoId || novoId === lojaAtivaId) return;
    setTrocando(true);
    try {
      const res = await fetch('/api/lojas/ativa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lojaId: novoId }),
      });
      if (res.ok) {
        router.refresh();
      }
    } finally {
      setTrocando(false);
    }
  }

  return (
    <select
      aria-label="Trocar loja ativa"
      className="pn-seletor-loja"
      value={lojaAtivaId}
      disabled={trocando}
      onChange={(e) => aoTrocar(e.target.value)}
    >
      {lojas.map((l) => (
        <option key={l.id} value={l.id}>
          {l.nome}
        </option>
      ))}
    </select>
  );
}
