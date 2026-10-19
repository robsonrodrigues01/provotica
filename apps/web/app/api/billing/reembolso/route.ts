import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { pedirReembolso } from '@provotica/billing';
import { obterDependenciasBilling } from '@/lib/billing';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const sessaoLoja = await lojaDaSessao();
  if (!sessaoLoja.ok) {
    return sessaoLoja.resposta;
  }

  try {
    const corpo = await request.json();
    const motivo = corpo.motivo ? String(corpo.motivo).trim() : '';

    if (!motivo) {
      return NextResponse.json(
        { erro: 'motivo_obrigatorio', mensagem: 'Informe o motivo do reembolso.' },
        { status: 400 }
      );
    }

    const deps = obterDependenciasBilling();
    const pedido = await pedirReembolso(deps, sessaoLoja.loja.id, motivo);

    return NextResponse.json(
      {
        sucesso: true,
        pedido,
      },
      { status: 200 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { erro: 'erro_reembolso', mensagem: err?.message || String(err) },
      { status: 400 }
    );
  }
}
