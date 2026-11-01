import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { obterCadastro, removerFotoExtra } from '@provotica/db';
import { criarArmazenamento } from '@provotica/storage';
import { cadastroParaApi } from '@/lib/cadastro-guiado';

export const dynamic = 'force-dynamic';

export async function DELETE(_request: NextRequest, contexto: { params: Promise<{ id: string; fotoId: string }> }) {
  const auth = await lojaDaSessao();
  if (!auth.ok) return auth.resposta;
  const { loja } = auth;
  const { id, fotoId } = await contexto.params;

  const chave = await removerFotoExtra(loja.id, id, fotoId).catch(() => null);
  if (!chave) return NextResponse.json({ erro: 'Foto não encontrada' }, { status: 404 });
  await criarArmazenamento().remover([chave]);

  return NextResponse.json(cadastroParaApi((await obterCadastro(loja.id, id))!));
}
