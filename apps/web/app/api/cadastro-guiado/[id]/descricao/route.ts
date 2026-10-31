import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { ErroLoja, obterCadastro, salvarDescricao } from '@provotica/db';
import { cadastroParaApi } from '@/lib/cadastro-guiado';

export const dynamic = 'force-dynamic';

/** O lojista revisou e editou a descricao. */
export async function PUT(request: NextRequest, contexto: { params: Promise<{ id: string }> }) {
  const auth = await lojaDaSessao();
  if (!auth.ok) return auth.resposta;
  const { loja } = auth;
  const { id } = await contexto.params;

  const corpo = await request.json().catch(() => null);
  const descricao = typeof corpo?.descricao === 'string' ? corpo.descricao.trim() : '';
  if (descricao.length === 0 || descricao.length > 1000) {
    return NextResponse.json({ erro: 'A descrição precisa ter de 1 a 1000 caracteres' }, { status: 422 });
  }

  try {
    await salvarDescricao(loja.id, id, { descricao });
  } catch (err) {
    if (err instanceof ErroLoja && err.codigo === 'produto_nao_encontrado') {
      return NextResponse.json({ erro: 'Armação não encontrada' }, { status: 404 });
    }
    throw err;
  }
  return NextResponse.json(cadastroParaApi((await obterCadastro(loja.id, id))!));
}
