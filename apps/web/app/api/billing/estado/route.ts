import { NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { estadoDoPlano } from '@provotica/billing';
import { obterDependenciasBilling } from '@/lib/billing';

export const dynamic = 'force-dynamic';

export async function GET() {
  const sessaoLoja = await lojaDaSessao();
  if (!sessaoLoja.ok) {
    return sessaoLoja.resposta;
  }

  try {
    const deps = obterDependenciasBilling();
    const estado = await estadoDoPlano(deps, sessaoLoja.loja.id);
    return NextResponse.json(estado, { status: 200 });
  } catch (err: any) {
    return NextResponse.json(
      { erro: 'erro_obter_estado', mensagem: err?.message || String(err) },
      { status: 500 }
    );
  }
}
