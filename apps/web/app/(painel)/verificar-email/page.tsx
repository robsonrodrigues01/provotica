import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { MolduraAcesso } from '../../_identidade/moldura-acesso';
import { FormularioVerificar } from './formulario-verificar';

export const metadata: Metadata = {
  title: 'Verificar e-mail',
};

export default function VerificarEmailPage() {
  return (
    <MolduraAcesso titulo="Falta só confirmar seu e-mail." texto="É rápido e deixa sua conta segura.">
      <Suspense>
        <FormularioVerificar />
      </Suspense>
    </MolduraAcesso>
  );
}
