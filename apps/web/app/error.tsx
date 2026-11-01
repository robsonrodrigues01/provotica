'use client';

import React from 'react';
import { urlSite } from '@provotica/shared';
import { PaginaErro } from './_identidade/pagina-erro';

export default function ErrorBoundary({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <PaginaErro
      titulo="Algo deu errado do nosso lado"
      texto="Já fomos avisados. Tente de novo em instantes. Se continuar, fale com a gente e informe o código abaixo."
      detalhe={error.digest ? `Código do erro: ${error.digest}` : undefined}
    >
      <button type="button" className="btn btn-l btn-lg" onClick={reset}>
        Tentar de novo
      </button>
      <a className="btn btn-ow btn-lg" href={urlSite('/contato')}>
        Falar com a gente
      </a>
    </PaginaErro>
  );
}
