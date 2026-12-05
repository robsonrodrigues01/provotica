import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { POSICOES_FOTO, type PosicaoFoto } from '@provotica/shared';
import { ErroLoja, obterCadastro, salvarCaptura } from '@provotica/db';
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

  let antigas: string[] = [];
  try {
    const { chaveAnterior, chaveTratadaAnterior } = await salvarCaptura(loja.id, id, posicao, chave);
    antigas = [chaveAnterior, chaveTratadaAnterior].filter((c): c is string => Boolean(c) && c !== chave);
  } catch (err) {
    // O banco pode ter confirmado a troca antes de a conexão falhar.
    const atual = await obterCadastro(loja.id, id).catch(() => undefined);
    if (!atual?.capturas.some((foto) => foto.posicao === posicao && foto.chave === chave)) {
      const rejeicaoConfirmada = err instanceof ErroLoja
        || (err instanceof Error && 'code' in err && typeof err.code === 'string' && /^(22|23)[0-9A-Z]{3}$/.test(err.code));
      if (rejeicaoConfirmada && atual !== undefined) {
        await armazenamento.remover([chave]).catch(() => console.warn('Falha ao limpar a captura rejeitada.'));
      }
      if (err instanceof ErroLoja && err.codigo === 'produto_nao_encontrado') {
        return NextResponse.json({ erro: 'Armação não encontrada' }, { status: 404 });
      }
      if (err instanceof ErroLoja && err.codigo === 'cadastro_fechado') {
        return NextResponse.json({ erro: 'Esta armação já está sendo gerada ou pronta: não dá para trocar as fotos.' }, { status: 409 });
      }
      throw err;
    }
  }

  if (antigas.length > 0) {
    await armazenamento.remover(antigas).catch(() => console.warn('Falha ao limpar as capturas substituídas.'));
  }

  const cadastro = await recalcularStatus(loja.id, id, { aoTrocarFoto: true });
  if (!cadastro) return NextResponse.json({ erro: 'Armação não encontrada' }, { status: 404 });
  return NextResponse.json(cadastroParaApi(cadastro), { status: 201 });
}
