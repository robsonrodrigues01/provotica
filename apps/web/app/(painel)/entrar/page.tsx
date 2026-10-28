import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { MolduraAcesso } from '../../_identidade/moldura-acesso';
import { FormularioEntrar } from './formulario-entrar';

export const metadata: Metadata = {
  title: 'Entrar',
};

export default function EntrarPage() {
  return (
    <MolduraAcesso
      titulo="Sua vitrine está esperando."
      itens={['Produtos, créditos e plano em um só lugar', 'Indicadores da sua loja', 'Endereço, cores e WhatsApp']}
    >
      <Suspense>
        <FormularioEntrar />
      </Suspense>
    </MolduraAcesso>
  );
}
