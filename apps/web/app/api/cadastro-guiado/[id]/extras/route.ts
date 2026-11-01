import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { ErroLoja, adicionarFotoExtra, obterCadastro, type TipoFotoExtra } from '@provotica/db';
import { criarArmazenamento } from '@provotica/storage';
import { cadastroParaApi } from '@/lib/cadastro-guiado';
import { guardarFotoDoCorpo } from '@/lib/foto-upload';

export const dynamic = 'force-dynamic';

const TIPOS: TipoFotoExtra[] = ['em_uso', 'na_caixa', 'detalhe', 'ambiente'];

/** Foto extra (corpo = a imagem; ?tipo=): aparece na loja depois das fotos tratadas e nao entra no 3D. */
export async function POST(request: NextRequest, contexto: { params: Promise<{ id: string }> }) {
  const auth = await lojaDaSessao();
  if (!auth.ok) return auth.resposta;
  const { loja } = auth;
  const { id } = await contexto.params;

  const tipo = request.nextUrl.searchParams.get('tipo') as TipoFotoExtra | null;
  if (!tipo || !TIPOS.includes(tipo)) return NextResponse.json({ erro: 'Tipo da foto inválido' }, { status: 422 });

  const guardada = await guardarFotoDoCorpo(request, loja.id, 'extra');
  if (!guardada.ok) return guardada.resposta;

  try {
    await adicionarFotoExtra(loja.id, id, guardada.chave, tipo);
  } catch (err) {
    await criarArmazenamento().remover([guardada.chave]);
    if (err instanceof ErroLoja && err.codigo === 'produto_nao_encontrado') {
      return NextResponse.json({ erro: 'Armação não encontrada' }, { status: 404 });
    }
    if (err instanceof ErroLoja && err.codigo === 'limite_fotos') {
      return NextResponse.json({ erro: 'Cada armação aceita até 8 fotos extras' }, { status: 422 });
    }
    throw err;
  }
  return NextResponse.json(cadastroParaApi((await obterCadastro(loja.id, id))!), { status: 201 });
}
