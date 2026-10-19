import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { trocarPlano, type PlanoId } from '@provotica/billing';
import { obterDependenciasBilling } from '@/lib/billing';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const sessaoLoja = await lojaDaSessao();
  if (!sessaoLoja.ok) {
    return sessaoLoja.resposta;
  }

  try {
    const corpo = await request.json();
    const novoPlanoId = corpo.novoPlanoId || corpo.planoId;

    if (!novoPlanoId) {
      return NextResponse.json(
        { erro: 'plano_invalido', mensagem: 'Informe o novo plano desejado.' },
        { status: 400 }
      );
    }

    const deps = obterDependenciasBilling();
    const assinatura = await trocarPlano(
      deps,
      sessaoLoja.loja.id,
      novoPlanoId as PlanoId
    );

    return NextResponse.json(
      {
        sucesso: true,
        assinatura,
      },
      { status: 200 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { erro: 'erro_trocar_plano', mensagem: err?.message || String(err) },
      { status: 400 }
    );
  }
}
