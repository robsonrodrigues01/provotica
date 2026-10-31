import { NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { criarRascunho } from '@provotica/db';

export const dynamic = 'force-dynamic';

/** Comeca o cadastro de uma armacao nova. */
export async function POST() {
  const auth = await lojaDaSessao();
  if (!auth.ok) return auth.resposta;

  const id = await criarRascunho(auth.loja.id);
  return NextResponse.json({ id }, { status: 201 });
}
