import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { POSICOES_FOTO, type PosicaoFoto } from '@provotica/shared';
import { ErroLoja, salvarCaptura } from '@provotica/db';
import { criarArmazenamento } from '@provotica/storage';
import { guardarFotoDoCorpo } from '@/lib/foto-upload';
import { cadastroParaApi, recalcularStatus } from '@/lib/cadastro-guiado';

export const dynamic = 'force-dynamic';

/** Recebe a foto de uma posicao (corpo = a imagem) e troca a anterior, se houver. */
export async function POST(request: NextRequest, contexto: { params: Promise<{ id: string }> }) {
  const auth = await lojaDaSessao();
  if (!auth.ok) return auth.resposta;
  const { loja } = auth;
  const { id } = await contexto.params;

  const posicao = request.nextUrl.searchParams.get('posicao') as PosicaoFoto | null;
  if (!posicao || !POSICOES_FOTO.includes(posicao)) {
    return NextResponse.json({ erro: 'Posição da foto inválida' }, { status: 422 });
  }

  const armazenamento = criarArmazenamento();
  const guardada = await guardarFotoDoCorpo(request, loja.id, 'captura');
  if (!guardada.ok) return guardada.resposta;
  const chave = guardada.chave;

  try {
    const { chaveAnterior, chaveTratadaAnterior } = await salvarCaptura(loja.id, id, posicao, chave);
    const antigas = [chaveAnterior, chaveTratadaAnterior].filter((c): c is string => Boolean(c));
    if (antigas.length > 0) await armazenamento.remover(antigas);
  } catch (err) {
    await armazenamento.remover([chave]);
    if (err instanceof ErroLoja && err.codigo === 'produto_nao_encontrado') {
      return NextResponse.json({ erro: 'Armação não encontrada' }, { status: 404 });
    }
    if (err instanceof ErroLoja && err.codigo === 'cadastro_fechado') {
      return NextResponse.json({ erro: 'Esta armação já está sendo gerada ou pronta: não dá para trocar as fotos.' }, { status: 409 });
    }
    throw err;
  }

  const cadastro = await recalcularStatus(loja.id, id, { aoTrocarFoto: true });
  return NextResponse.json(cadastroParaApi(cadastro!), { status: 201 });
}
