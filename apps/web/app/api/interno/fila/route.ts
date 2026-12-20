import { NextResponse } from 'next/server';
import { obterFila3dInterno } from '@provotica/db';
import { operadorInternoDaSessao } from '@/lib/operador-interno';

export const dynamic = 'force-dynamic';

export async function GET() {
  const guarda = await operadorInternoDaSessao();
  if (!guarda.ok) return guarda.resposta;
  return NextResponse.json(await obterFila3dInterno(guarda.operador.id));
}
