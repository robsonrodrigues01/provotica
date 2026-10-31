'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';

export function NovaArmacao({ rotulo = '+ Nova armação', claro = false }: { rotulo?: string; claro?: boolean }) {
  const router = useRouter();
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');

  const comecar = async () => {
    setErro('');
    setCarregando(true);
    try {
      const res = await fetch('/api/cadastro-guiado', { method: 'POST' });
      if (!res.ok) {
        setErro('Não foi possível começar. Tente de novo.');
        setCarregando(false);
        return;
      }
      const { id } = await res.json();
      router.push(`/painel/armacoes/${id}`);
    } catch {
      setErro('Erro de conexão. Tente de novo.');
      setCarregando(false);
    }
  };

  return (
    <div>
      <button type="button" className={`ar-btn ${claro ? 'ar-btn-l' : 'ar-btn-p'}`} onClick={comecar} disabled={carregando}>
        {carregando ? 'Abrindo...' : rotulo}
      </button>
      {erro ? (
        <p role="alert" className="ar-erro">
          {erro}
        </p>
      ) : null}
    </div>
  );
}
