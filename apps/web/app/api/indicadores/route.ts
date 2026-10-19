import { NextRequest, NextResponse } from 'next/server';
import { lojaDaSessao } from '@/lib/loja-da-sessao';
import { obterIndicadoresDaLoja, type DiasIndicadores } from './obter-indicadores';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const sessaoRes = await lojaDaSessao();
  if (!sessaoRes.ok) {
    return sessaoRes.resposta;
  }

  const { searchParams } = new URL(request.url);
  const diasParam = searchParams.get('dias');
  let dias: DiasIndicadores = 30;

  if (diasParam !== null && diasParam !== '') {
    if (diasParam !== '7' && diasParam !== '30' && diasParam !== '90') {
      return NextResponse.json(
        { erro: 'Parâmetro dias inválido. Valores aceitos: 7, 30 ou 90.' },
        { status: 400 }
      );
    }
    dias = Number(diasParam) as DiasIndicadores;
  }

  try {
    // A loja SEMPRE vem da sessao do lojista autenticado, ignorando qualquer query ou corpo
    const indicadores = await obterIndicadoresDaLoja(sessaoRes.loja.id, dias);
    return NextResponse.json(indicadores);
  } catch (err: any) {
    return NextResponse.json(
      { erro: 'Erro interno ao consultar indicadores da loja.' },
      { status: 500 }
    );
  }
}
