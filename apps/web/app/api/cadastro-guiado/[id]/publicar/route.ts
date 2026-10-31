import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { ErroLoja, obterCadastro, publicarCadastro } from '@provotica/db';
import { cadastroParaApi } from '@/lib/cadastro-guiado';

export const dynamic = 'force-dynamic';

export async function POST(_request: NextRequest, contexto: { params: Promise<{ id: string }> }) {
  const auth = await lojaDaSessao();
  if (!auth.ok) return auth.resposta;
  const { loja } = auth;
  const { id } = await contexto.params;

  try {
    await publicarCadastro(loja.id, id);
  } catch (err) {
    if (err instanceof ErroLoja && err.codigo === 'cadastro_nao_pronto') {
      return NextResponse.json({ erro: 'O 3D ainda não está pronto' }, { status: 409 });
    }
    throw err;
  }
  return NextResponse.json(cadastroParaApi((await obterCadastro(loja.id, id))!));
}
