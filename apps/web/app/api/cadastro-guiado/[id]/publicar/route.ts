import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { ErroLoja, obterCadastro, publicarCadastro } from '@provotica/db';
import { cadastroParaApi, fichaDoCadastro } from '@/lib/cadastro-guiado';
import { validarFichaGuiada } from '@provotica/shared';
import { gerar3dHabilitado } from '@/lib/gerar-3d';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(_request: NextRequest, contexto: { params: Promise<{ id: string }> }) {
  const auth = await lojaDaSessao();
  if (!auth.ok) return auth.resposta;
  const { loja } = auth;
  const { id } = await contexto.params;
  if (!UUID.test(id)) return NextResponse.json({ erro: 'Armação não encontrada' }, { status: 404 });

  const gerar3d = gerar3dHabilitado();

  try {
    await publicarCadastro(loja.id, id, gerar3d ? undefined : (cadastro) => validarFichaGuiada(fichaDoCadastro(cadastro)).ok);
  } catch (err) {
    if (err instanceof ErroLoja && err.codigo === 'cadastro_nao_pronto') {
      const erro = gerar3d
        ? 'O 3D ainda não está pronto'
        : 'Esta armação ainda não pode ser publicada. Confira as cinco fotos e a ficha.';
      return NextResponse.json({ erro }, { status: 409 });
    }
    throw err;
  }
  const cadastro = await obterCadastro(loja.id, id);
  if (!cadastro) return NextResponse.json({ erro: 'Armação não encontrada' }, { status: 404 });
  return NextResponse.json(cadastroParaApi(cadastro));
}
