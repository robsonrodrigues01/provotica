import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { POSICOES_FOTO, type PosicaoFoto } from '@provotica/shared';
import { ErroLoja, obterCadastro, salvarCaptura, validarCadastroParaCaptura } from '@provotica/db';
import { guardarFotoDoCorpo } from '@/lib/foto-upload';
import { cadastroParaApi, recalcularStatus } from '@/lib/cadastro-guiado';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  if (!UUID.test(id)) return NextResponse.json({ erro: 'Armação não encontrada' }, { status: 404 });

  // Chaves de captura também podem ser usadas como fotos de outros cadastros.
  let chave: string | undefined;
  try {
    await validarCadastroParaCaptura(loja.id, id);
    const guardada = await guardarFotoDoCorpo(request, loja.id, 'captura');
    if (!guardada.ok) return guardada.resposta;
    chave = guardada.chave;
    await salvarCaptura(loja.id, id, posicao, chave);
  } catch (err) {
    // O banco pode ter confirmado a troca antes de a conexão falhar.
    const atual = chave ? await obterCadastro(loja.id, id).catch(() => undefined) : undefined;
    if (!atual?.capturas.some((foto) => foto.posicao === posicao && foto.chave === chave)) {
      if (err instanceof ErroLoja && err.codigo === 'produto_nao_encontrado') {
        return NextResponse.json({ erro: 'Armação não encontrada' }, { status: 404 });
      }
      if (err instanceof ErroLoja && err.codigo === 'cadastro_fechado') {
        return NextResponse.json({ erro: 'Esta armação já está sendo gerada ou pronta: não dá para trocar as fotos.' }, { status: 409 });
      }
      if (err instanceof ErroLoja && err.codigo === 'captura_substituida') {
        return NextResponse.json({ erro: 'Uma foto mais recente já foi salva para esta posição.' }, { status: 409 });
      }
      throw err;
    }
  }

  const cadastro = await recalcularStatus(loja.id, id, { aoTrocarFoto: true });
  if (!cadastro) return NextResponse.json({ erro: 'Armação não encontrada' }, { status: 404 });
  return NextResponse.json(cadastroParaApi(cadastro), { status: 201 });
}
