import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { descreverCadastro } from '@provotica/motor';
import { obterCadastro } from '@provotica/db';
import { cadastroParaApi, obterMotor, portasDoCadastro } from '@/lib/cadastro-guiado';

export const dynamic = 'force-dynamic';

/** A IA le as 5 fotos e escreve a descricao. Nao gasta credito. */
export async function POST(_request: NextRequest, contexto: { params: Promise<{ id: string }> }) {
  const auth = await lojaDaSessao();
  if (!auth.ok) return auth.resposta;
  const { loja } = auth;
  const { id } = await contexto.params;

  const resultado = await descreverCadastro(portasDoCadastro(loja.id, id), obterMotor(), id);
  if (!resultado.ok) {
    const status = resultado.erro === 'nao_encontrado' ? 404 : resultado.erro === 'motor_indisponivel' ? 503 : 422;
    return NextResponse.json(resultado, { status });
  }

  return NextResponse.json(cadastroParaApi((await obterCadastro(loja.id, id))!));
}
