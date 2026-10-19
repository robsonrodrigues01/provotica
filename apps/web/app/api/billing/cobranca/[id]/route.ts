import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { obterDependenciasBilling } from '@/lib/billing';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const sessaoLoja = await lojaDaSessao();
  if (!sessaoLoja.ok) {
    return sessaoLoja.resposta;
  }

  try {
    const { id } = await context.params;
    const deps = obterDependenciasBilling();
    const cobranca = await deps.repo.buscarCobrancaPorId(id);

    if (!cobranca || cobranca.lojaId !== sessaoLoja.loja.id) {
      return NextResponse.json(
        { erro: 'cobranca_nao_encontrada' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        cobranca: {
          ...cobranca,
          brCodeImagemBase64: cobranca.brCodeImagem || null,
        },
        id: cobranca.id,
        status: cobranca.status,
        brCode: cobranca.brCode,
        brCodeImagemBase64: cobranca.brCodeImagem,
        valorCentavos: cobranca.valorCentavos,
      },
      { status: 200 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { erro: 'erro_consultar_cobranca', mensagem: err?.message || String(err) },
      { status: 500 }
    );
  }
}
