import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { contratarAssinatura, type PlanoId } from '@provotica/billing';
import { obterDependenciasBilling } from '@/lib/billing';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const sessaoLoja = await lojaDaSessao();
  if (!sessaoLoja.ok) {
    return sessaoLoja.resposta;
  }

  try {
    const corpo = await request.json();
    const planoId = (corpo.planoId as PlanoId) || 'essencial';
    const forma = (corpo.forma as 'cartao' | 'pix') || 'pix';

    const usuario = sessaoLoja.sessao.usuario;
    const cliente = {
      nome: usuario.name || sessaoLoja.loja.nome,
      email: usuario.email,
      celular: sessaoLoja.loja.whatsapp || undefined,
    };

    const deps = obterDependenciasBilling();
    const resultado = await contratarAssinatura(deps, {
      lojaId: sessaoLoja.loja.id,
      planoId,
      forma,
      cliente,
    });

    return NextResponse.json(resultado, { status: 200 });
  } catch (err: any) {
    console.error('[ERRO CONTRATAR]:', err);
    return NextResponse.json(
      { erro: 'erro_contratar', mensagem: err?.message || String(err) },
      { status: 400 }
    );
  }
}
