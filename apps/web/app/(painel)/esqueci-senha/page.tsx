import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { MolduraAcesso } from '../../_identidade/moldura-acesso';
import { FormularioEsqueci } from './formulario-esqueci';

export const metadata: Metadata = {
  title: 'Esqueci a senha',
};

export default function EsqueciSenhaPage() {
  return (
    <MolduraAcesso titulo="Acontece. Vamos recuperar seu acesso.">
      <Suspense>
        <FormularioEsqueci />
      </Suspense>
    </MolduraAcesso>
  );
}
