import React from 'react';
import { listarEmpresasInterno } from '@provotica/db';
import { exigirOperadorInternoPagina } from '@/lib/operador-interno';
import { ContasEmpresaCliente } from './contas-cliente';

export const dynamic = 'force-dynamic';

export default async function InternoContasPage() {
  const { operador } = await exigirOperadorInternoPagina();
  const empresas = await listarEmpresasInterno(operador.id);

  return <ContasEmpresaCliente empresasIniciais={empresas} />;
}
