'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { authClient } from '@/lib/auth-client';

export function BotaoSair() {
  const router = useRouter();
  const [saindo, setSaindo] = useState(false);

  const handleSair = async () => {
    setSaindo(true);
    try {
      await authClient.signOut();
    } catch {
      // Ignora erro de rede ao deslogar
    } finally {
      router.push('/entrar');
      router.refresh();
    }
  };

  return (
    <button
      type="button"
      onClick={handleSair}
      disabled={saindo}
      className="btn btn-secondary"
      style={{ minHeight: 38, padding: '6px 16px', fontSize: '0.875rem' }}
    >
      {saindo ? 'Saindo...' : 'Sair'}
    </button>
  );
}
