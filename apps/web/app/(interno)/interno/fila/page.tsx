import React from 'react';
import { obterFila3dInterno } from '@provotica/db';
import { exigirOperadorInternoPagina } from '@/lib/operador-interno';
import { FilaCliente } from './fila-cliente';

export const dynamic = 'force-dynamic';

export default async function InternoFilaPage() {
  const { operador } = await exigirOperadorInternoPagina();
  const fila = await obterFila3dInterno(operador.id);

  return <FilaCliente filaInicial={fila} />;
}
