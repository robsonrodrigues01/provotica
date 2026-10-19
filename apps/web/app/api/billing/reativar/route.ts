import { NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { reativarAssinatura } from '@provotica/billing';
import { obterDependenciasBilling } from '@/lib/billing';

export const dynamic = 'force-dynamic';

export async function POST() {
  const sessaoLoja = await lojaDaSessao();
  if (!sessaoLoja.ok) {
    return sessaoLoja.resposta;
  }

  try {
    const deps = obterDependenciasBilling();
    const assinatura = await reativarAssinatura(deps, sessaoLoja.loja.id);

    return NextResponse.json(
      {
        sucesso: true,
        assinatura,
      },
      { status: 200 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { erro: 'erro_reativar', mensagem: err?.message || String(err) },
      { status: 400 }
    );
  }
}
