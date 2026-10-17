import React from 'react';
import {
  montarLinkWhatsApp,
  montarMensagemQueroEste,
  urlProduto,
} from '@provotica/shared';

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
      >
        Quero este
      </a>
    </div>
  );
}
