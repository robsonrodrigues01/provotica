import { NextRequest, NextResponse } from 'next/server';
import { obterSessao } from '@/lib/sessao';
import { COOKIE_LOJA_ATIVA, ehUuidValido } from '@/lib/loja-da-sessao';
import { lojaDoUsuarioPorId } from '@provotica/db';

const TRINTA_DIAS_EM_SEGUNDOS = 60 * 60 * 24 * 30;

export async function POST(request: NextRequest) {
  try {
    const sessao = await obterSessao();
    if (!sessao || !sessao.usuario) {
      return NextResponse.json({ erro: 'Não autenticado' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const lojaId = String(body.lojaId || '').trim();

    if (!ehUuidValido(lojaId)) {
      return NextResponse.json(
        { erro: 'Identificador de Loja inválido' },
        { status: 400 },
      );
    }

    const loja = await lojaDoUsuarioPorId(sessao.usuario.id, lojaId);
    if (!loja) {
      return NextResponse.json(
        { erro: 'Loja não pertence a este Lojista' },
        { status: 403 },
      );
    }

    const resposta = NextResponse.json({
      sucesso: true,
      loja,
    });

    resposta.cookies.set(COOKIE_LOJA_ATIVA, loja.id, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: process.env.NODE_ENV === 'production',
      maxAge: TRINTA_DIAS_EM_SEGUNDOS,
    });

    return resposta;
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Falha ao trocar Loja ativa';
    return NextResponse.json({ erro: msg }, { status: 500 });
  }
}
