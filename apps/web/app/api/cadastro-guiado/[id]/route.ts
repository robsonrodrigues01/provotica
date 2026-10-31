import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { obterCadastro } from '@provotica/db';
import { cadastroParaApi } from '@/lib/cadastro-guiado';

export const dynamic = 'force-dynamic';

export async function GET(_request: NextRequest, contexto: { params: Promise<{ id: string }> }) {
  const auth = await lojaDaSessao();
  if (!auth.ok) return auth.resposta;

  const { id } = await contexto.params;
  const cadastro = await obterCadastro(auth.loja.id, id);
  if (!cadastro) return NextResponse.json({ erro: 'Armação não encontrada' }, { status: 404 });

  return NextResponse.json(cadastroParaApi(cadastro));
}
