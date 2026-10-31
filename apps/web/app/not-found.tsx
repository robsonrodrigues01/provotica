import React from 'react';
import { urlSite } from '@provotica/shared';
import { Destaque404, PaginaErro } from './_identidade/pagina-erro';

export default function NotFound() {
  return (
    <PaginaErro
      destaque={<Destaque404 />}
      titulo="Não achamos essa página"
      texto="O endereço pode ter mudado ou ter sido digitado errado. Volte para o início e continue de onde parou."
    >
      <a className="btn btn-l btn-lg" href={urlSite('/')}>
        Ir para o início
      </a>
      <a className="btn btn-ow btn-lg" href={urlSite('/contato')}>
        Falar com a gente
      </a>
    </PaginaErro>
  );
}
