import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { comprarPack } from '@provotica/billing';
import { obterDependenciasBilling } from '@/lib/billing';
import { gerar3dHabilitado, RECUSA_GERAR_3D } from '@/lib/gerar-3d';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  if (!gerar3dHabilitado()) return NextResponse.json(RECUSA_GERAR_3D, { status: 503 });
  const sessaoLoja = await lojaDaSessao();
  if (!sessaoLoja.ok) {
    return sessaoLoja.resposta;
  }

  try {
    const corpo = await request.json();
    const quantidade = Number(corpo.quantidade) || 1;
    const forma = (corpo.forma as 'pix' | 'cartao') || 'pix';

    const deps = obterDependenciasBilling();
    const cobranca = await comprarPack(deps, {
      lojaId: sessaoLoja.loja.id,
      quantidade,
      forma,
    });

    return NextResponse.json(
      {
        cobranca: {
          ...cobranca,
          brCodeImagemBase64: cobranca.brCodeImagem || null,
        },
        id: cobranca.id,
        brCode: cobranca.brCode,
        brCodeImagemBase64: cobranca.brCodeImagem,
      },
      { status: 200 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { erro: 'erro_comprar_pack', mensagem: err?.message || String(err) },
      { status: 400 }
    );
  }
}
