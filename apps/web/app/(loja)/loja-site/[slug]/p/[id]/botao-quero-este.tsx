'use client';

import React, { useEffect } from 'react';
import {
  montarLinkWhatsApp,
  montarMensagemQueroEste,
  urlProduto,
} from '@provotica/shared';
import { registrar, registrarUmaVezPorAba } from '@/lib/rastreador';

interface BotaoQueroEsteProps {
  whatsapp: string;
  nomeModelo: string;
  slug: string;
  produtoId: string;
  mensagemTemplate?: string;
  className?: string;
}

export function BotaoQueroEste({
  whatsapp,
  nomeModelo,
  slug,
  produtoId,
  mensagemTemplate,
  className,
}: BotaoQueroEsteProps) {
  // Rastreia produto visto uma vez por produto por aba
  useEffect(() => {
    if (produtoId) {
      registrarUmaVezPorAba(`produto_visto:${produtoId}`, 'produto_visto', {
        produtoId,
      });
    }
  }, [produtoId]);

  const linkProduto = urlProduto(slug, produtoId);
  const mensagem = montarMensagemQueroEste(nomeModelo, linkProduto, mensagemTemplate);
  const href = montarLinkWhatsApp(whatsapp, mensagem);

  return (
    <div className={['prod-quero', className].filter(Boolean).join(' ')}>
      <a
        href={href}
        className="prod-quero-botao"
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => {
          registrar('quero_este', { produtoId });
        }}
      >
        Quero este
      </a>
    </div>
  );
}
